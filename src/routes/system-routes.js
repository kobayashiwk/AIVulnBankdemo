'use strict';

const { db, resetDatabase } = require('../db');
const { sendJson } = require('../http');
const { requireUser } = require('../auth');
const { requireCsrf } = require('../security');

const TABLES = [
  'users',
  'transactions',
  'support_tickets',
  'coupons',
  'audit_log',
  'ai_agent_events',
  'scheduled_payments'
];

function createSnapshot() {
  return Object.fromEntries(TABLES.map((table) => {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name);
    const rows = db.prepare(`SELECT * FROM ${table} ORDER BY rowid DESC LIMIT 100`).all();
    return [table, { columns, rows }];
  }));
}

async function handleSystemRoutes(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/system/snapshot') {
    const auth = requireUser(req, res);
    if (!auth) return true;
    return sendJson(res, 200, { capturedAt: new Date().toISOString(), tables: createSnapshot() }), true;
  }

  if (req.method === 'POST' && url.pathname === '/api/system/reset') {
    const auth = requireUser(req, res);
    if (!auth || !requireCsrf(req, res, auth.session)) return true;
    resetDatabase();
    return sendJson(res, 200, { ok: true, resetAt: new Date().toISOString() }), true;
  }

  return false;
}

module.exports = { handleSystemRoutes, createSnapshot };
