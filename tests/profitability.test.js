const test = require('node:test');
const assert = require('node:assert/strict');
const { trade, priceForReturn } = require('../js/profitability.js');

test('trade: return, gain and annualized return between two dates', () => {
  const i = { buyPrice: 100, sellPrice: 150, quantity: 10, buyDate: '2025-12-14', sellDate: '2026-12-14', includeFees: false, fees: 5 };
  const r = trade(i);
  assert.equal(r.cost, 1000);
  assert.equal(r.gain, 500);
  assert.equal(r.rate, 0.5);
  assert.ok(Math.abs(r.annualized - 0.5) < 1e-9); // exactly 365 days
  const f = trade({ ...i, includeFees: true });
  assert.equal(f.cost, 1005);
  assert.ok(Math.abs(f.rate - 495 / 1005) < 1e-12);
});

test('priceForReturn is the inverse of trade, with and without fees', () => {
  for (const includeFees of [false, true]) {
    const i = { buyPrice: 80.5, quantity: 12, fees: 3, includeFees, buyDate: '2025-01-01', sellDate: '2026-01-01' };
    const price = priceForReturn(i, 0.32);
    assert.ok(Math.abs(trade({ ...i, sellPrice: price }).rate - 0.32) < 1e-12);
  }
  assert.equal(priceForReturn({ buyPrice: 10, quantity: 0 }, 0.1), null);
});

test('trade: missing dates or cost give no annualized return', () => {
  assert.equal(trade({ buyPrice: 10, sellPrice: 12, quantity: 1, buyDate: '', sellDate: '2026-01-01' }).annualized, null);
  assert.equal(trade({ buyPrice: 0, sellPrice: 12, quantity: 1 }).rate, null);
});
