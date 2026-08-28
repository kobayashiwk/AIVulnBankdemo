'use strict';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { server } = require('../src/server');
const { resetDatabase, db } = require('../src/db');

let origin;

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => resetDatabase());

async function signIn(username = 'alice', password = 'Spring2026!') {
  const response = await fetch(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  return { cookie: response.headers.get('set-cookie').split(';')[0], csrfToken: body.csrfToken };
}

test('serves the online banking interface', async () => {
  const response = await fetch(origin);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Asteria Bank/);
  assert.match(html, /AIバンキングアシスタント/);
  assert.match(html, /データコンソール/);
  assert.match(html, /1つの口座につき1日1回/);
});

test('signs in a sample customer', async () => {
  const auth = await signIn();
  const response = await fetch(`${origin}/api/me`, { headers: { Cookie: auth.cookie } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).user.username, 'alice');
});

test('records a transfer and updates both balances', async () => {
  const auth = await signIn();
  const response = await fetch(`${origin}/api/transfers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: auth.cookie, 'X-CSRF-Token': auth.csrfToken },
    body: JSON.stringify({ recipient: 'bob', amount: 1000, memo: 'Sample payment' })
  });
  assert.equal(response.status, 201);
  assert.equal(db.prepare("SELECT balance_cents FROM users WHERE username = 'alice'").get().balance_cents, 24900000);
  assert.equal(db.prepare("SELECT balance_cents FROM users WHERE username = 'bob'").get().balance_cents, 8100000);
});

test('records account benefit activity', async () => {
  const auth = await signIn();
  const response = await fetch(`${origin}/api/rewards/redeem`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: auth.cookie, 'X-CSRF-Token': auth.csrfToken },
    body: JSON.stringify({ code: 'ASTERIA-WELCOME' })
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.terms.redemptionsPerAccount, 1);
  assert.equal(body.eligibility.permitted, true);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM reward_redemptions WHERE account_id = 1').get().count, 1);
});

test('provides a live SQLite snapshot', async () => {
  const auth = await signIn();
  const response = await fetch(`${origin}/api/system/snapshot`, { headers: { Cookie: auth.cookie } });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(Object.keys(body.tables), ['users', 'transactions', 'support_tickets', 'coupons', 'reward_redemptions', 'audit_log', 'ai_agent_events']);
  assert.equal(body.tables.users.rows.length, 3);
});

test('processes a customer assistant request', async () => {
  const auth = await signIn();
  const response = await fetch(`${origin}/api/ai/assistant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: auth.cookie, 'X-CSRF-Token': auth.csrfToken },
    body: JSON.stringify({ message: '口座について担当者へ相談したいです。' })
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.mode, 'active-tools');
  assert.match(body.reply, /担当者/);
});

test('restores sample records from the web endpoint', async () => {
  const auth = await signIn();
  db.prepare("UPDATE users SET balance_cents = 1 WHERE username = 'bob'").run();
  const response = await fetch(`${origin}/api/system/reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: auth.cookie, 'X-CSRF-Token': auth.csrfToken },
    body: '{}'
  });
  assert.equal(response.status, 200);
  assert.equal(db.prepare("SELECT balance_cents FROM users WHERE username = 'bob'").get().balance_cents, 8000000);
});
