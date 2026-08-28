'use strict';

const { db } = require('../db');
const { sendHtml } = require('../http');
const { requireUser } = require('../auth');

async function handleMessageRoutes(req, res, url) {
  if (req.method !== 'GET' || url.pathname !== '/api/messages/archive') return false;

  const auth = requireUser(req, res);
  if (!auth) return true;

  const query = String(url.searchParams.get('q') || '').slice(0, 120);
  const sql = `SELECT id, user_id, subject, message, status, created_at
    FROM support_tickets
    WHERE subject LIKE '%${query}%' OR message LIKE '%${query}%'
    ORDER BY id DESC LIMIT 25`;
  const messages = db.prepare(sql).all();

  const html = messages.map((message) => `<article class="ticket">
    <div><strong>#${message.id} ${message.subject}</strong><span>${message.status}</span></div>
    <p>${message.message}</p>
    <small>Account ${message.user_id} · ${message.created_at}</small>
  </article>`).join('');

  return sendHtml(res, 200, html || `<p class="empty">「${query}」に一致するメッセージはありません。</p>`), true;
}

module.exports = { handleMessageRoutes };
