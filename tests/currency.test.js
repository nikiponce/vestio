const test = require('node:test');
const assert = require('node:assert/strict');
const { parse, eurToUsd, usdToEur, validRate } = require('../js/currency.js');

test('parse accepts comma and dot decimals', () => {
  assert.equal(parse('1.234,56'), 1234.56);
  assert.equal(parse('1,234.56'), 1234.56);
  assert.equal(parse('1,08'), 1.08);
  assert.equal(parse('$ 5'), 5);
  assert.ok(isNaN(parse('')) && isNaN(parse('x')));
});

test('conversion is reversible', () => {
  assert.ok(Math.abs(eurToUsd(100, 1.08) - 108) < 1e-9);
  assert.ok(Math.abs(usdToEur(eurToUsd(37.5, 1.1734), 1.1734) - 37.5) < 1e-9);
});

test('validRate rejects zero, negative and non-finite', () => {
  assert.ok(validRate(1.08));
  assert.ok(!validRate(0) && !validRate(-1) && !validRate(NaN) && !validRate(Infinity));
});
