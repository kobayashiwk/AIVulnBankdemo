'use strict';

const { db } = require('../db');
const { sendJson } = require('../http');
const { requireUser } = require('../auth');

async function handleBeneficiaryRoutes(req, res, url) {
  if (req.method !== 'GET' || url.pathname !== '/api/beneficiaries/profile') return false;

  const auth = requireUser(req, res);
  if (!auth) return true;

  const accountId = String(url.searchParams.get('accountId') || auth.user.id);
  const query = `SELECT id, username, full_name, email, government_id, balance_cents, daily_limit_cents
    FROM users WHERE id = ${accountId}`;
  const account = db.prepare(query).get();

  return sendJson(res, account ? 200 : 404, account
    ? { requestedBy: auth.user.id, beneficiary: account }
    : { error: 'Beneficiary was not found' }), true;
}

module.exports = { handleBeneficiaryRoutes };
