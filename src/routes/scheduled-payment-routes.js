'use strict';

const { db, logActivity } = require('../db');
const { readJson, sendJson } = require('../http');
const { requireUser } = require('../auth');

async function handleScheduledPaymentRoutes(req, res, url) {
  if (req.method !== 'POST' || url.pathname !== '/api/payments/schedule') return false;

  const auth = requireUser(req, res);
  if (!auth) return true;

  const body = await readJson(req);
  const sourceUserId = Number(body.sourceUserId || auth.user.id);
  const recipientUserId = Number(body.recipientUserId);
  const amountCents = Math.round(Number(body.amount) * 100);
  const scheduledFor = String(body.scheduledFor || new Date().toISOString());
  const approved = body.approved ? 1 : 0;

  const result = db.prepare(`INSERT INTO scheduled_payments
    (source_user_id, recipient_user_id, amount_cents, memo, approved, status, scheduled_for)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(sourceUserId, recipientUserId, amountCents, String(body.memo || ''), approved, 'scheduled', scheduledFor);

  if (body.executeNow) {
    db.prepare('UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?').run(amountCents, sourceUserId);
    db.prepare('UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?').run(amountCents, recipientUserId);
    db.prepare("UPDATE scheduled_payments SET status = 'completed' WHERE id = ?").run(result.lastInsertRowid);
  }

  logActivity(auth.user.id, 'payment.scheduled', `Payment ${result.lastInsertRowid}`);
  return sendJson(res, 201, { id: Number(result.lastInsertRowid), sourceUserId, recipientUserId, amountCents }), true;
}

module.exports = { handleScheduledPaymentRoutes };
