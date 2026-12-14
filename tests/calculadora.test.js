const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// The calculator is a single HTML file: its pure core sits between CORE markers
const html = fs.readFileSync(path.join(__dirname, '../calculadora.html'), 'utf8');
const core = html.match(/\/\* CORE[\s\S]*?\/\* END CORE \*\//)[0];
const { parse, taxByBrackets, compute } = new Function(core + '; return { parse, taxByBrackets, compute };')();
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `expected ${b}, got ${a}`);
const st = (o) => ({ amount: '350', price: '1200', sell: '1500', fees: '0', tax: '', ...o });

test('parse accepts comma and dot decimals', () => {
  assert.equal(parse('1.234,56'), 1234.56);
  assert.equal(parse('1,234.56'), 1234.56);
  assert.equal(parse('12,5'), 12.5);
  assert.equal(parse(' 3.5 € '), 3.5);
  assert.ok(isNaN(parse('')) && isNaN(parse('abc')));
});

test('example from the brief: 350 EUR at 1200, sell 1500', () => {
  const r = compute(st({}));
  near(r.grossPct, 25); near(r.final, 437.5); near(r.gross, 87.5);
  near(r.tax, 87.5 * 0.19); near(r.net, 87.5 * 0.81); near(r.netPct, 87.5 * 0.81 / 350 * 100);
});

test('units and average price from amount and price', () => {
  const r = compute(st({ amount: '2000', price: '12,5', sell: '15' }));
  near(r.units, 160); near(r.invested, 2000); near(r.avg, 12.5); near(r.grossPct, 20);
});

test('progressive brackets and effective rate', () => {
  const t = taxByBrackets(60000);
  near(t.total, 6000 * 0.19 + 44000 * 0.21 + 10000 * 0.23);
  near(t.effective, t.total / 60000);
  assert.equal(taxByBrackets(-5).total, 0);
  near(taxByBrackets(400000).total, 6000 * .19 + 44000 * .21 + 150000 * .23 + 100000 * .27 + 100000 * .30);
});

test('loss: no tax, net equals result after fees', () => {
  const r = compute(st({ sell: '1000', fees: '5' }));
  assert.ok(r.afterFees < 0); assert.equal(r.tax, 0); near(r.net, r.afterFees);
});

test('fees reduce the gain before tax; manual rate overrides brackets', () => {
  const r = compute(st({ fees: '7,5', tax: '10' }));
  near(r.afterFees, 80); near(r.tax, 8); near(r.net, 72);
});

test('invalid input gives messages, never NaN/Infinity', () => {
  for (const s of [st({ amount: '', price: '' }), st({ amount: '-5', price: '10' }), st({ amount: '100', price: '0' }), st({ sell: '' }), st({ fees: '-3' })]) {
    const r = compute(s);
    assert.ok(r.messages.length > 0);
    for (const v of Object.values(r)) if (typeof v === 'number') assert.ok(Number.isFinite(v));
  }
});
