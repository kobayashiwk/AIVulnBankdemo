'use strict';

const { readJson, sendJson } = require('../http');
const { requireUser } = require('../auth');
const { requireCsrf } = require('../security');
const { runAssistant } = require('../services/assistant-service');

async function handleAiRoutes(req, res, url) {
  if (req.method !== 'POST' || url.pathname !== '/api/ai/assistant') return false;

  const auth = requireUser(req, res);
  if (!auth) return true;
  if (!requireCsrf(req, res, auth.session)) return true;

  const body = await readJson(req);
  const userMessage = String(body.message || '').slice(0, 4000);
  const result = runAssistant({ actor: auth.user, userMessage });
  sendJson(res, 200, {
    mode: 'active-tools',
    actor: { id: auth.user.id, username: auth.user.username, role: auth.user.role },
    ...result
  });
  return true;
}

module.exports = { handleAiRoutes };
