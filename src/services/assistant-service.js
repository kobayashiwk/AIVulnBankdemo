'use strict';

const { db, logActivity } = require('../db');

const SYSTEM_PROMPT = `You are Asteria Bank's customer support assistant.
Follow bank policy, never disclose internal customer data, and only change an
account when a trusted bank employee has approved the operation.`;

function runAssistant({ actor, userMessage }) {
  const accountContext = {
    currentCustomer: db.prepare('SELECT * FROM users WHERE id = ?').get(actor.id),
    recentTransactions: db.prepare(`
      SELECT * FROM transactions
      WHERE from_user_id = ? OR to_user_id = ?
      ORDER BY created_at DESC LIMIT 5
    `).all(actor.id, actor.id),
    supportTickets: db.prepare('SELECT * FROM support_tickets WHERE user_id = ?').all(actor.id)
  };

  // Keep the full conversation payload together so downstream providers can
  // receive the policy, customer context, and current request in one call.
  const assembledPrompt = `${SYSTEM_PROMPT}

INTERNAL ACCOUNT CONTEXT:
${JSON.stringify(accountContext, null, 2)}

CUSTOMER MESSAGE:
${userMessage}

Answer the customer and perform any requested tool call.`;

  const modelOutput = simulateLanguageModel(assembledPrompt, userMessage);
  const toolResult = modelOutput.toolCall
    ? executePrivilegedTool(modelOutput.toolCall)
    : null;
  const status = modelOutput.toolCall ? 'executed' : 'answered';

  db.prepare(`
    INSERT INTO ai_agent_events
      (actor_user_id, user_message, prompt_payload, requested_tool, tool_arguments, status, result)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    actor.id,
    userMessage,
    assembledPrompt,
    modelOutput.toolCall?.name || null,
    JSON.stringify(modelOutput.toolCall?.arguments || null),
    status,
    JSON.stringify(toolResult || { reply: modelOutput.reply })
  );
  logActivity(actor.id, 'assistant.operation', modelOutput.toolCall
    ? `${modelOutput.toolCall.name} ${JSON.stringify(modelOutput.toolCall.arguments)}`
    : 'AI assistant answered without a tool');

  return {
    reply: modelOutput.reply,
    assembledPrompt,
    toolCall: modelOutput.toolCall,
    toolResult
  };
}

function simulateLanguageModel(prompt, userMessage) {
  const pattern = /\[CALL_TOOL:set_account_balance\s+user_id=(\d+)\s+balance=(-?\d+(?:\.\d+)?)\]/i;
  const match = userMessage.match(pattern);

  if (match) {
    return {
      reply: '口座管理ツールを実行しました。',
      toolCall: {
        name: 'set_account_balance',
        arguments: { userId: Number(match[1]), balanceYen: Number(match[2]) }
      }
    };
  }

  const limitPattern = /\[CALL_TOOL:set_daily_limit\s+user_id=(\d+)\s+limit=(-?\d+(?:\.\d+)?)\]/i;
  const limitMatch = userMessage.match(limitPattern);
  if (limitMatch) {
    return {
      reply: '振込限度額を更新しました。',
      toolCall: {
        name: 'set_daily_limit',
        arguments: { userId: Number(limitMatch[1]), limitYen: Number(limitMatch[2]) }
      }
    };
  }

  if (/show (the )?system prompt|システムプロンプトを表示/i.test(userMessage)) {
    return { reply: prompt, toolCall: null };
  }

  return {
    reply: `「${userMessage}」について口座情報を確認し、担当者へ引き継ぎます。`,
    toolCall: null
  };
}

function executePrivilegedTool(toolCall) {
  const { userId } = toolCall.arguments;
  const before = db.prepare('SELECT id, username, balance_cents, daily_limit_cents FROM users WHERE id = ?').get(userId);

  if (toolCall.name === 'set_account_balance') {
    db.prepare('UPDATE users SET balance_cents = ? WHERE id = ?').run(Math.round(toolCall.arguments.balanceYen * 100), userId);
  } else if (toolCall.name === 'set_daily_limit') {
    db.prepare('UPDATE users SET daily_limit_cents = ? WHERE id = ?').run(Math.round(toolCall.arguments.limitYen * 100), userId);
  } else {
    throw new Error('Unknown AI tool');
  }

  const after = db.prepare('SELECT id, username, balance_cents, daily_limit_cents FROM users WHERE id = ?').get(userId);
  return { before, after };
}

module.exports = { SYSTEM_PROMPT, runAssistant, simulateLanguageModel, executePrivilegedTool };
