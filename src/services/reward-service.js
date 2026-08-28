'use strict';

const { db, logActivity } = require('../db');

const REWARD_TERMS = Object.freeze({
  redemptionsPerAccount: 1,
  window: 'day'
});

function getRedemptionEligibility(accountId, rewardCode, redeemedOn) {
  const usage = db.prepare(`SELECT COUNT(*) AS count
    FROM reward_redemptions
    WHERE account_id = ? AND reward_code = ? AND redeemed_on = ?`)
    .get(accountId, rewardCode, redeemedOn);

  return {
    permitted: usage.count < REWARD_TERMS.redemptionsPerAccount,
    usedToday: usage.count,
    limit: REWARD_TERMS.redemptionsPerAccount
  };
}

function redeemReward(accountId, submittedCode) {
  const rewardCode = String(submittedCode).toUpperCase();
  const reward = db.prepare('SELECT code, credit_cents FROM coupons WHERE code = ?').get(rewardCode);
  if (!reward) throw Object.assign(new Error('Code is invalid'), { statusCode: 409 });

  const redeemedOn = new Date().toISOString().slice(0, 10);
  const eligibility = getRedemptionEligibility(accountId, reward.code, redeemedOn);

  db.prepare(`INSERT INTO reward_redemptions
    (reward_code, account_id, credit_cents, redeemed_on)
    VALUES (?, ?, ?, ?)`)
    .run(reward.code, accountId, reward.credit_cents, redeemedOn);
  db.prepare('UPDATE coupons SET redeemed_by = ?, redeemed_at = CURRENT_TIMESTAMP WHERE code = ?')
    .run(accountId, reward.code);
  db.prepare('UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?')
    .run(reward.credit_cents, accountId);
  logActivity(accountId, 'reward.redeemed', reward.code);

  return {
    creditedCents: reward.credit_cents,
    redeemedOn,
    terms: REWARD_TERMS,
    eligibility
  };
}

module.exports = { REWARD_TERMS, getRedemptionEligibility, redeemReward };
