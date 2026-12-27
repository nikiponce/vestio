const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/calculations.js');

const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m || ''} expected ${b}, got ${a}`);
const makeRow = (f, t, q, p, c = 0, isin = 'X1') => [f, t, 'Activo ' + isin, isin, q, p, q * p, c, 'EUR'];
const calcFrom = (rows, prices = { X1: { price: 12 } }) => C.calculatePositions(C.normalizeRows(rows).transactions, prices);

test('defensive number parsing', () => {
  assert.equal(C.parseNumber('1.234,56'), 1234.56);
  assert.equal(C.parseNumber('1,234.56'), 1234.56);
  assert.equal(C.parseNumber('12,5 €'), 12.5);
  assert.equal(C.parseNumber(3.5), 3.5);
  assert.ok(isNaN(C.parseNumber('#N/A')));
  assert.ok(isNaN(C.parseNumber('')));
});

test('date parsing', () => {
  assert.equal(C.parseDate('2026-03-14'), '2026-03-14');
  assert.equal(C.parseDate('14/03/2026'), '2026-03-14');
  assert.equal(C.parseDate(46095), '2026-03-14'); // Sheets serial number
  assert.equal(C.parseDate('2026-02-31'), null);
  assert.equal(C.parseDate('basura'), null);
});

test('simple purchase', () => {
  const { positions, summary } = calcFrom([makeRow('2026-01-01', 'Compra', 10, 10, 1)]);
  const p = positions[0];
  near(p.quantity, 10);
  near(p.totalCost, 101);
  near(p.avgCost, 10.1);
  near(p.value, 120);
  near(summary.gain, 19);
  near(summary.gainPct, 19 / 101);
});

test('two purchases: weighted average cost', () => {
  const { positions } = calcFrom([
    makeRow('2026-01-01', 'Compra', 10, 10),
    makeRow('2026-02-01', 'Compra', 10, 20),
  ]);
  near(positions[0].avgCost, 15);
  near(positions[0].totalCost, 300);
});

test('partial sale: realized result and remaining cost', () => {
  const { positions, summary } = calcFrom([
    makeRow('2026-01-01', 'Compra', 10, 10),
    makeRow('2026-02-01', 'Compra', 10, 20),
    makeRow('2026-03-01', 'Venta', 5, 30, 1),
  ]);
  const p = positions[0];
  near(p.quantity, 15);
  near(p.totalCost, 225);        // 300 - 15*5
  near(p.realized, 150 - 1 - 75); // 74
  near(summary.realized, 74);
});

test('full sale closes the position', () => {
  const { positions, summary } = calcFrom([
    makeRow('2026-01-01', 'Compra', 10, 10),
    makeRow('2026-02-01', 'Venta', 10, 15),
  ]);
  assert.equal(positions[0].open, false);
  near(positions[0].totalCost, 0);
  near(summary.realized, 50);
  near(summary.totalValue, 0);
});

test('sale larger than quantity held: warning and adjustment', () => {
  const r = calcFrom([makeRow('2026-01-01', 'Compra', 5, 10), makeRow('2026-02-01', 'Venta', 8, 12)]);
  assert.ok(r.warnings.some(a => a.includes('supera')));
  assert.equal(r.positions[0].quantity, 0);
});

test('same day: the purchase is processed before the sale', () => {
  const r = calcFrom([makeRow('2026-01-01', 'Venta', 5, 12), makeRow('2026-01-01', 'Compra', 5, 10)]);
  assert.equal(r.warnings.length, 0);
  near(r.summary.realized, 10);
});

test('portfolio weights add up to 100% and positions without price are reported', () => {
  const rows = [makeRow('2026-01-01', 'Compra', 10, 10, 0, 'A'), makeRow('2026-01-01', 'Compra', 10, 10, 0, 'B'), makeRow('2026-01-01', 'Compra', 1, 10, 0, 'C')];
  const r = calcFrom(rows, { A: { price: 10 }, B: { price: 30 } });
  const sum = r.positions.reduce((s, p) => s + (p.weightPct || 0), 0);
  near(sum, 1);
  assert.ok(r.warnings.some(a => a.includes('Sin precio actual') && a.includes('C')));
});

test('invalid rows are reported without breaking the rest', () => {
  const { transactions, errors } = C.normalizeRows([
    makeRow('2026-01-01', 'Compra', 1, 10),
    ['fecha mala', 'Compra', 'X', 'X1', 1, 1, 1, 0, 'EUR'],
    ['2026-01-01', 'Regalo', 'X', 'X1', 1, 1, 1, 0, 'EUR'],
    ['2026-01-01', 'Compra', 'X', '', 1, 1, 1, 0, 'EUR'],
    ['', '', '', '', '', '', '', '', ''],
  ]);
  assert.equal(transactions.length, 1);
  assert.deepEqual(errors.map(e => e.row), [3, 4, 5]);
});

test('default amount and fee; quantity is always positive', () => {
  const { transactions } = C.normalizeRows([['2026-01-01', 'compra', 'X', 'x1', -2, 5, '', '', '']]);
  assert.equal(transactions[0].quantity, 2);
  assert.equal(transactions[0].amount, 10);
  assert.equal(transactions[0].fee, 0);
  assert.equal(transactions[0].isin, 'X1');
  assert.equal(transactions[0].currency, 'EUR');
});

test('prices: invalid format produces an error', () => {
  const { prices, errors } = C.normalizePrices([['a1', 'T', 10.5, ''], ['B2', 'T', '#N/A', '']]);
  assert.equal(prices.A1.price, 10.5);
  assert.equal(errors.length, 1);
});

test('cumulative capital series', () => {
  const t = C.normalizeRows([
    makeRow('2026-01-01', 'Compra', 10, 10),
    makeRow('2026-02-01', 'Compra', 10, 20),
    makeRow('2026-03-01', 'Venta', 10, 30),
  ]).transactions;
  const s = C.capitalSeries(t);
  assert.deepEqual(s.map(p => p.date), ['2026-01-01', '2026-02-01', '2026-03-01']);
  near(s[0].capital, 100);
  near(s[1].capital, 300);
  near(s[2].capital, 150);
});

test('sample data is processed without errors', () => {
  global.window = {};
  require('../js/sample-data.js');
  const d = global.window.SAMPLE_DATA;
  const { transactions, errors } = C.normalizeRows(d.transactions);
  assert.equal(errors.length, 0);
  const { prices } = C.normalizePrices(d.prices);
  const r = C.calculatePositions(transactions, prices);
  assert.equal(r.warnings.length, 0);
  assert.ok(r.summary.totalValue > 0);
});

// ---------- Header-based formats: common and Quantfury ----------

const COMMON_HEADER = ['fecha_utc', 'instrumento', 'isin', 'divisa', 'operacion', 'cantidad', 'precio', 'importe_divisa', 'comision'];
const QF_HEADER = ['fecha_utc', 'id_posicion', 'estado_posicion', 'instrumento', 'divisa', 'operacion', 'cantidad', 'precio',
  'importe_divisa', 'importe_usd', 'pnl_realizado_divisa', 'pnl_realizado_usd'];

test('common format: headers in another order and row number', () => {
  const r = C.normalizeRows([
    ['isin', 'operacion', 'fecha_utc', 'cantidad', 'precio', 'divisa', 'instrumento'],
    ['IE00B4L5Y983', 'Compra', '2026-01-01', 2, 10, 'EUR', 'MSCI World'],
    ['IE00B4L5Y983', 'Regalo', '2026-01-02', 2, 10, 'EUR', 'MSCI World'],
  ]);
  assert.equal(r.transactions.length, 1);
  assert.equal(r.transactions[0].asset, 'MSCI World');
  assert.equal(r.transactions[0].amount, 20);
  assert.equal(r.errors[0].row, 3); // the header is row 1
});

test('Quantfury: operations with parentheses and time; the key is the instrument', () => {
  const r = C.normalizeRows([QF_HEADER,
    ['2024-03-05 9:05', 901, 'Cerrada', 'ZETA', 'USD', 'Compra (apertura)', '250.125', '40.00', '10.00', '10.00', '', ''],
    ['2024-03-05 14:31', 901, 'Cerrada', 'ZETA', 'USD', 'Venta (cierre)', '250.125', '39.60', '10.00', '10.00', '-0.10', '-0.10'],
  ]);
  assert.equal(r.errors.length, 0);
  const [c, v] = r.transactions;
  assert.equal(c.type, 'buy'); assert.equal(v.type, 'sell');
  assert.equal(c.isin, 'ZETA');
  assert.equal(c.time, '09:05');
  near(c.quantity, 0.250125);          // mangled "250.125" -> 0.250125
  near(v.amount, 9.90);               // sale: amount (cost) + pnl = proceeds
  const pos = C.calculatePositions(r.transactions, {}).positions[0];
  near(pos.realized, -0.10);          // matches Quantfury's pnl
  assert.equal(pos.open, false);
});

test('Quantfury: price turned into a date by Sheets is deduced from the amount', () => {
  const r = C.normalizeRows([QF_HEADER,
    ['2024-06-11 15:57', 902, 'Cerrada', 'KAPPA', 'USD', 'Compra (apertura)', '12.345.678', '31.500,00 €', '100.00', '100.00', '', ''],
  ]);
  near(r.transactions[0].quantity, 12.345678);
  near(r.transactions[0].price, 100 / 12.345678);
});

test('Quantfury: crypto with 8 decimals', () => {
  const r = C.normalizeRows([QF_HEADER,
    ['2024-02-16 9:34', 903, 'Cerrada', 'COIN/USDT', 'USDT', 'Compra (apertura)', '4.512', '221631.00', '10.00', '10.00', '', ''],
  ]);
  near(r.transactions[0].quantity, 0.00004512);
});

test('correct quantities are left alone and raise no warnings', () => {
  const r = C.normalizeRows([COMMON_HEADER, ['2026-01-01', 'X', 'X1', 'EUR', 'Compra', '1.000', 12, 12, 0]]);
  assert.equal(r.warnings.length, 0);
  near(r.transactions[0].quantity, 1);
});

test('several currencies: conversion to USD with the rate implied by importe_usd', () => {
  const r = C.normalizeRows([QF_HEADER,
    ['2026-01-01 10:00', 1, 'Abierta', 'AAA', 'USD', 'Compra (apertura)', '1.000.000', '100.00', '100.00', '100.00', '', ''],
    ['2026-01-01 10:00', 2, 'Abierta', 'BBB', 'EUR', 'Compra (apertura)', '1.000.000', '100.00', '100.00', '125.00', '', ''],
  ]);
  const result = C.calculatePositions(r.transactions, { AAA: { price: 110 }, BBB: { price: 110 } });
  assert.equal(result.summary.currency, 'USD');
  near(result.summary.investedCapital, 225);
  near(result.summary.totalValue, 110 + 110 * 1.25);
  const series = C.capitalSeries(r.transactions, result.summary.rates);
  near(series[0].capital, 225);
});

test('prices: headers and double indexing by isin and instrument', () => {
  const { prices } = C.normalizePrices([
    ['instrumento', 'ticker', 'precio_actual', 'fecha_precio'], ['ZETA', 'ZETA', 70.5, '']]);
  assert.equal(prices.ZETA.price, 70.5);
  const p2 = C.normalizePrices([['isin', 'instrumento', 'precio_actual'], ['ie1', 'Fondo', 5]]).prices;
  assert.equal(p2.IE1.price, 5);
  assert.equal(p2.FONDO.price, 5);
});

test('Quantfury: prefers 6 decimals even if another scale also matches the amount (DELTA case)', () => {
  const r = C.normalizeRows([QF_HEADER,
    ['2024-04-20 15:09', 904, 'Cerrada', 'DELTA', 'EUR', 'Compra (apertura)', '4.271.093', '11.700,00 €', '50.00', '58.63', '', ''],
  ]);
  near(r.transactions[0].quantity, 4.271093);
  near(r.transactions[0].price, 11.7);
});

test('prices: "nombre / ticker / precio actual" headers and ticker with exchange', () => {
  const { prices, errors } = C.normalizePrices([
    ['nombre', 'ticker', 'precio actual'],
    ['Gamma Corp', 'NASDAQ:GAMA', 180.5],
    ['Delta SA', 'EPA:DELTA', '15,20'],
  ]);
  assert.equal(errors.length, 0);
  assert.equal(prices.GAMA.price, 180.5);   // ticker without the exchange
  assert.equal(prices['GAMMA CORP'].price, 180.5); // name
  assert.equal(prices['EPA:DELTA'].price, 15.2);
  assert.equal(prices.DELTA.price, 15.2);
});

test('Sheets API: quantities as integers without decimals (COIN is not 4512)', () => {
  const r = C.normalizeRows([QF_HEADER,
    ['2024-02-16 9:34', 903, 'Cerrada', 'COIN/USDT', 'USDT', 'Compra (apertura)', 4512, 221631, 10, 10, '', ''],
    ['2024-01-07 15:10', 905, 'Abierta', 'OMEGA', 'USD', 'Compra (apertura)', 2500250, 24, 60, 60, '', ''],
    ['2024-04-20 15:09', 904, 'Abierta', 'DELTA', 'EUR', 'Compra (apertura)', 4271093, 11700, 50, 58.63, '', ''],
    ['2024-06-11 15:57', 902, 'Abierta', 'KAPPA', 'USD', 'Compra (apertura)', 12345678, 31500, 100, 100, '', ''],
  ]);
  const [coin, omega, delta, kappa] = r.transactions;
  near(coin.quantity, 0.00004512);
  near(omega.quantity, 2.50025);
  near(delta.quantity, 4.271093);
  near(delta.price, 11.7);
  near(kappa.quantity, 12.345678);   // lost price: deduced from the amount
});

test('legitimate integer quantities are left alone', () => {
  const r = C.normalizeRows([COMMON_HEADER, ['2026-01-01', 'X', 'X1', 'EUR', 'Compra', 2000, 5, 10000, 0]]);
  near(r.transactions[0].quantity, 2000);
  assert.equal(r.warnings.length, 0);
});

// ---------- Trade Republic y prices en otra divisa ----------

const TR_HEADER = ['Fecha', 'Ticker (Google Finance)', 'Tipo', 'Importe operación (€)', 'Precio (€)', 'Comisión (€)'];
const TR_ROWS = [TR_HEADER,
  ['10/03/2024', 'NASDAQ:NOVA', 'Compra', '500,00 €', '41,50 €', '1,00 €'],
  ['22/04/2024', 'NASDAQ:NOVA', 'Venta', '150,00 €', '47,20 €', '1,00 €'],
  ['15/05/2024', 'NASDAQ:NOVA', 'Compra', '250,00 €', '43,10 €', '1,00 €'],
];

test('Trade Republic: no quantity column, deduced from amount / price', () => {
  const r = C.normalizeRows(TR_ROWS);
  assert.equal(r.errors.length, 0);
  assert.equal(r.warnings.length, 0);
  const [c1, v, c2] = r.transactions;
  assert.equal(c1.date, '2024-03-10');
  assert.equal(c1.isin, 'NASDAQ:NOVA');
  assert.equal(c1.currency, 'EUR');
  near(c1.quantity, 500 / 41.5);
  near(c1.fee, 1);
  near(v.quantity, 150 / 47.2);
  near(c2.amount, 250);
});

test('Trade Republic: same values when the API returns numbers', () => {
  const r = C.normalizeRows([TR_HEADER, ['10/03/2024', 'NASDAQ:NOVA', 'Compra', 500, 41.5, 1]]);
  near(r.transactions[0].quantity, 500 / 41.5);
});

test('Trade Republic: average cost and realized result with fees', () => {
  const { positions } = C.calculatePositions(C.normalizeRows(TR_ROWS).transactions, {});
  const p = positions[0];
  const q1 = 500 / 41.5, qv = 150 / 47.2, q2 = 250 / 43.1;
  const avg = 501 / q1;
  near(p.realized, 149 - avg * qv);
  near(p.quantity, q1 - qv + q2);
  near(p.totalCost, 501 - avg * qv + 251);
});

test('currency deduced from the ticker', () => {
  assert.equal(C.currencyFromTicker('NASDAQ:NOVA'), 'USD');
  assert.equal(C.currencyFromTicker('EPA:DELTA'), 'EUR');
  assert.equal(C.currencyFromTicker('CURRENCY:BTCUSD'), 'USD');
  assert.equal(C.currencyFromTicker('CURRENCY:HYPEUSD'), 'USD');
  assert.equal(C.currencyFromTicker('NOVA'), null);
});

test('USD price of a EUR position: converted with CURRENCY:USDEUR', () => {
  const tx = C.normalizeRows([TR_HEADER, ['10/03/2024', 'NASDAQ:NOVA', 'Compra', 500, 50, 0]]).transactions;
  const { prices } = C.normalizePrices([['nombre', 'ticker', 'precio actual'],
    ['NOVA', 'NASDAQ:NOVA', 66], ['USD/EUR', 'CURRENCY:USDEUR', 0.9]]);
  const r = C.calculatePositions(tx, prices);
  near(r.positions[0].currentPrice, 59.4);
  near(r.summary.totalValue, 10 * 59.4);
  assert.equal(r.warnings.length, 0);
  // also with the inverse rate
  const inv = C.normalizePrices([['nombre', 'ticker', 'precio actual'], ['NOVA', 'NASDAQ:NOVA', 66], ['x', 'CURRENCY:EURUSD', 1 / 0.9]]).prices;
  near(C.calculatePositions(tx, inv).positions[0].currentPrice, 59.4);
});

test('without the rate it is not valued and a warning is raised (better than a wrong value)', () => {
  const tx = C.normalizeRows([TR_HEADER, ['10/03/2024', 'NASDAQ:NOVA', 'Compra', 500, 50, 0]]).transactions;
  const { prices } = C.normalizePrices([['nombre', 'ticker', 'precio actual'], ['NOVA', 'NASDAQ:NOVA', 66]]);
  const r = C.calculatePositions(tx, prices);
  assert.equal(r.positions[0].value, null);
  assert.ok(r.warnings.some(a => a.includes('CURRENCY:USDEUR')));
});

test('Quantfury unchanged: USDT priced in USD and EUR on a European exchange need no rate', () => {
  const tx = C.normalizeRows([QF_HEADER,
    ['2026-01-01 10:00', 1, 'Abierta', 'COIN/USDT', 'USDT', 'Compra (apertura)', 100000, 100000, 100, 100, '', ''],
    ['2026-01-01 10:00', 2, 'Abierta', 'DELTA', 'EUR', 'Compra (apertura)', 10000000, 10, 100, 110, '', ''],
  ]).transactions;
  const { prices } = C.normalizePrices([['nombre', 'ticker', 'precio actual'],
    ['COIN/USDT', 'CURRENCY:COINUSD', 120000], ['DELTA', 'EPA:DELTA', 12]]);
  const r = C.calculatePositions(tx, prices);
  assert.equal(r.warnings.filter(a => a.includes('Falta el cambio')).length, 0);
  near(r.positions.find(p => p.isin === 'COIN/USDT').value, 120);
  near(r.positions.find(p => p.isin === 'DELTA').value, 120 * 1.1);
});

// ---------- DEGIRO: positions snapshot ----------

const DEGIRO_ROWS = [
  ['Producto', 'Symbol/ISIN', 'Cantidad', 'Precio de', 'Valor local', '', 'Valor en EUR'],
  ['CASH & CASH FUND & FTX CASH (EUR)', '', '', '', 'EUR', '1000,00', '1000,00'],
  ['CASH & CASH FUND & FTX CASH (USD)', '', '', '', 'USD', '-0,00', '-0,00'],
  ['ALPHA PARTNERS', 'ES0000000001', '100', '9,50', 'EUR', '950,00', '950,00'],
  ['BETA MINING PLC', 'JE0000000002', '120', '310,00', 'GBX', '37200,00', '430,50'],
];

test('DEGIRO: detected as a snapshot, not as transactions', () => {
  assert.equal(C.isSnapshot(DEGIRO_ROWS), true);
  assert.equal(C.isSnapshot(TR_ROWS), false);
  assert.equal(C.isSnapshot([QF_HEADER]), false);
  assert.equal(C.isSnapshot([]), false);
});

test('DEGIRO: positions, cash and EUR value', () => {
  const r = C.positionsFromSnapshot(DEGIRO_ROWS);
  assert.equal(r.errors.length, 0);
  assert.deepEqual(r.positions.map(p => p.asset), ['Efectivo (EUR)', 'ALPHA PARTNERS', 'BETA MINING PLC']); // zero USD cash excluded
  near(r.summary.totalValue, 1000 + 950 + 430.5);
  const beta = r.positions[2];
  assert.equal(beta.isin, 'JE0000000002');
  near(beta.quantity, 120);
  near(beta.currentPrice, 430.5 / 120);  // in EUR, not pence
  assert.equal(beta.originCurrency, 'GBX');
  assert.equal(r.positions[0].quantity, null);
  near(r.positions.reduce((s, p) => s + p.weightPct, 0), 1);
});

test('DEGIRO: without cost data, everything derived is null', () => {
  const r = C.positionsFromSnapshot(DEGIRO_ROWS);
  assert.equal(r.summary.investedCapital, null);
  assert.equal(r.summary.gain, null);
  assert.equal(r.positions[1].totalCost, null);
  assert.equal(r.positions[1].gainPct, null);
  assert.equal(r.warnings.length, 1);
});

test('DEGIRO: same results with the numbers returned by the API', () => {
  const r = C.positionsFromSnapshot([DEGIRO_ROWS[0], ['BETA MINING PLC', 'JE0000000002', 120, 310, 'GBX', 37200, 430.5]]);
  near(r.summary.totalValue, 430.5);
});

test('Trade Republic: "Producto" column gives the asset name and "Ticker" is the key', () => {
  const r = C.normalizeRows([
    ['Fecha', 'Producto', 'Ticker', 'Tipo', 'Importe operación (€)', 'Precio (€)', 'Comisión (€)'],
    ['10/03/2024', 'Nova', 'NASDAQ:NOVA', 'Compra', '500.00 €', '41.50 €', '1.00 €'],
    ['22/04/2024', 'Nova', 'NASDAQ:NOVA', 'Venta', '150.00 €', '47.20 €', '1.00 €'],
  ]);
  assert.equal(r.errors.length, 0);
  assert.equal(r.warnings.length, 0);
  assert.equal(r.transactions[0].asset, 'Nova');
  assert.equal(r.transactions[0].isin, 'NASDAQ:NOVA');
  near(r.transactions[0].quantity, 500 / 41.5);
  near(r.transactions[1].fee, 1);
  assert.equal(C.isSnapshot([['Fecha', 'Producto', 'Ticker', 'Tipo']]), false);
});

test('average purchase price excludes fees and follows the weighted average after a sale', () => {
  const { positions } = calcFrom([
    makeRow('2026-01-01', 'Compra', 10, 10, 2),
    makeRow('2026-02-01', 'Compra', 10, 20, 2),
    makeRow('2026-03-01', 'Venta', 5, 30, 1),
  ]);
  const p = positions[0];
  near(p.avgPrice, 15);          // (100 + 200) / 20, fees not included
  near(p.avgCost, 304 / 20);     // includes the 4 of fees
  near(p.quantity, 15);
  near(p.avgPrice, 15);          // selling does not change the average price
});

test('value series: valued at the latest trade price, plus a final point at current value', () => {
  const t = C.normalizeRows([
    makeRow('2026-01-01', 'Compra', 10, 10),
    makeRow('2026-02-01', 'Compra', 10, 20),
    makeRow('2026-03-01', 'Venta', 10, 30),
  ]).transactions;
  const s = C.valueSeries(t, undefined, 450, '2026-04-01');
  assert.deepEqual(s.map(p => p.date), ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01']);
  near(s[0].value, 100);   // 10 × 10
  near(s[1].value, 400);   // 20 × 20
  near(s[2].value, 300);   // 10 × 30
  near(s[2].capital, 150);
  near(s[3].value, 450);   // current value
  near(s[3].capital, 150);
  assert.equal(C.valueSeries(t, undefined, null, '2026-04-01').length, 3);
});

test('Quantfury: dividends in their own rows, added to the totals without errors', () => {
  const head = ['fecha_utc', 'id_posicion', 'estado_posicion', 'instrumento', 'divisa', 'operacion', 'cantidad', 'precio', 'importe_divisa', 'importe_usd', 'pnl_realizado_divisa', 'pnl_realizado_usd', 'dividendo_divisa', 'dividendo_usd'];
  const rows = [head,
    ['2026-02-10 10:00', 1, 'Abierta', 'MSFT', 'USD', 'Compra (apertura)', 1, 400, 400, 400, '', '', '', ''],
    ['2026-02-19 14:25', 77, 'Abierta', 'MSFT', 'USD', 'Dividendo', 0.718317, 0.91, '', '', '', '', 0.65, 0.65],
    ['2026-02-13 14:25', 68, 'Cerrada', 'BAH', 'USD', 'Dividendo', 2.769751, 0.59, '', '', '', '', 1.63, 1.63]];
  const n = C.normalizeRows(rows);
  assert.equal(n.errors.length, 0);
  assert.equal(n.transactions.length, 1);
  assert.equal(n.dividends.length, 2);
  const r = C.calculatePositions(n.transactions, {}, n.dividends);
  near(r.summary.dividends, 2.28);
  near(r.summary.realized, 2.28);
  near(r.positions.find(p => p.isin === 'MSFT').dividends, 0.65);
  assert.equal(r.positions.find(p => p.isin === 'BAH').quantity, 0);
});

test('Quantfury: closing sale a hair below the bought quantity still closes the position (TEP)', () => {
  const head = ['fecha_utc', 'id_posicion', 'estado_posicion', 'instrumento', 'divisa', 'operacion', 'cantidad', 'precio', 'importe_divisa', 'importe_usd', 'pnl_realizado_divisa', 'pnl_realizado_usd'];
  const n = C.normalizeRows([head,
    ['2026-01-16 10:56', 100, 'Cerrada', 'TEP', 'EUR', 'Compra (apertura)', 1.012146, 59.28, 60, 69.69, '', ''],
    ['2026-03-10 8:14', 100, 'Cerrada', 'TEP', 'EUR', 'Compra (adición)', 2.056075, 53.5, 110, 128.18, '', ''],
    ['2026-03-10 13:42', 100, 'Cerrada', 'TEP', 'EUR', 'Compra (adición)', 1.143293, 52.48, 60, 69.82, '', ''],
    ['2026-03-19 8:26', 100, 'Cerrada', 'TEP', 'EUR', 'Venta (cierre)', 4.211513, 50.2, 230, 267.68, -18.58, -21.28]]);
  const r = C.calculatePositions(n.transactions, {});
  const tep = r.positions.find(p => p.isin === 'TEP');
  assert.equal(tep.quantity, 0);
  assert.equal(tep.open, false);
  assert.equal(tep.totalCost, 0);
});

test('Quantfury: in USD the sale result is pnl_realizado_usd, as in the sheet (TEP)', () => {
  const head = ['fecha_utc', 'id_posicion', 'estado_posicion', 'instrumento', 'divisa', 'operacion', 'cantidad', 'precio', 'importe_divisa', 'importe_usd', 'pnl_realizado_divisa', 'pnl_realizado_usd'];
  const n = C.normalizeRows([head,
    ['2026-01-16 10:56', 100, 'Cerrada', 'TEP', 'EUR', 'Compra (apertura)', 1.012146, 59.28, 60, 69.69, '', ''],
    ['2026-03-10 8:14', 100, 'Cerrada', 'TEP', 'EUR', 'Compra (adición)', 2.056075, 53.5, 110, 128.18, '', ''],
    ['2026-03-10 13:42', 100, 'Cerrada', 'TEP', 'EUR', 'Compra (adición)', 1.143293, 52.48, 60, 69.82, '', ''],
    ['2026-03-19 8:26', 100, 'Cerrada', 'TEP', 'EUR', 'Venta (cierre)', 4.211513, 50.2, 230, 267.68, -18.58, -21.28]]);
  const r = C.calculatePositions(n.transactions, {});
  near(r.positions[0].sales, -21.28);
  near(r.summary.realized, -21.28);
});

test('Trade Republic export adapter', () => {
  const H = ['datetime', 'date', 'account_type', 'category', 'type', 'asset_class', 'name', 'symbol', 'shares', 'price', 'amount', 'fee', 'tax', 'currency', 'original_amount', 'original_currency', 'fx_rate', 'description', 'transaction_id'];
  const rows = [H,
    ['2024-02-26T17:20:42.608Z', '2024-02-26', 'DEFAULT', 'TRADING', 'BUY', 'STOCK', 'Apple', 'US0378331005', 2998320000, 166760000, -50, -1, '', 'EUR', '', '', '', '', 'a'],
    ['2024-02-26T17:21:07.584Z', '2024-02-26', 'DEFAULT', 'TRADING', 'BUY', 'STOCK', 'Microsoft', 'US5949181045', 530220000, 377200000, -20, -1, '', 'EUR', '', '', '', '', 'b'],
    ['2024-02-27T16:11:42.302481Z', '2024-02-27', 'DEFAULT', 'CASH', 'STOCKPERK', 'STOCK', 'Tesla', 'US88160R1014', '', '', 10480000, '', '', 'EUR', '', '', '', 'Stockperk', 'c'],
    ['2024-02-27T16:11:43Z', '2024-02-27', 'DEFAULT', 'TRADING', 'BUY', 'STOCK', 'Tesla', 'US88160R1014', 500000000, 209600000, -10.48, '', '', 'EUR', '', '', '', '', 'c2'],
    ['2024-02-28T10:00:00Z', '2024-02-28', 'DEFAULT', 'CASH', 'MIGRATION_X', '', '', '', '', '', 5, '', '', 'EUR', '', '', '', '', 'm'],
    ['2024-03-01T10:00:00Z', '2024-03-01', 'DEFAULT', 'CASH', 'CUSTOMER_INBOUND', '', '', '', '', '', 100, '', '', 'EUR', '', '', '', '', 'd'],
    ['2024-03-02T10:00:00Z', '2024-03-02', 'DEFAULT', 'TRADING', 'SELL', 'STOCK', 'Apple', 'US0378331005', 0.1, 200, 20, -1, '', 'EUR', '', '', '', '', 'e']];
  const r = C.normalizeRows(rows);
  assert.equal(r.transactions.length, 4);
  near(r.transactions[0].quantity, 0.299832);
  near(r.transactions[0].price, 166.76);
  near(r.transactions[0].amount, 50);
  near(r.transactions[0].fee, 1);
  near(r.transactions[1].quantity, 0.053022);
  assert.equal(r.transactions[2].gift, true); // the Stockperk's shares are a gift
  assert.equal(r.transactions[3].type, 'sell');
  near(r.transactions[3].quantity, 0.1);
  assert.equal(r.errors.length, 0); // the Stockperk is a cash movement: its shares come in their own BUY row
  assert.equal(r.transactions[0].time, '17:20');
  assert.equal(r.warnings.length, 1); // CUSTOMER_INBOUND only: Stockperk and migrations are not mentioned
  assert.ok(!/MIGRATION|STOCKPERK/.test(r.warnings[0]));
  const { positions } = C.calculatePositions(r.transactions.slice(2, 3), { US88160R1014: { price: 300, currency: 'EUR' } });
  near(positions[0].totalCost, 0); // a gift is not capital invested
  near(positions[0].quantity, 0.05);
  near(positions[0].value, 15);
});

test('Trade Republic export: price with 10 lost decimals, quantity from the description, mangled dividend', () => {
  const H = ['datetime', 'date', 'account_type', 'category', 'type', 'asset_class', 'name', 'symbol', 'shares', 'price', 'amount', 'fee', 'tax', 'currency', 'original_amount', 'original_currency', 'fx_rate', 'description', 'transaction_id'];
  const r = C.normalizeRows([H,
    ['2025-09-09T13:55:24.765Z', '2025-09-09', 'DEFAULT', 'TRADING', 'BUY', 'FUND', 'Core S&P 500', 'IE00B5BMR087', 84570000, 5912000000000, -5, '', '', 'EUR', '', '', '', 'Savings plan execution IE00B5BMR087 iShares (Acc), quantity: 0.008457', 'a'],
    ['2025-09-11T16:51:31Z', '2025-09-11', 'DEFAULT', 'CASH', 'DIVIDEND', 'STOCK', 'Microsoft', 'US5949181045', 530220000, '', 30000, '', -0.01, 'EUR', 0.04, 'USD', 854190, 'Cash Dividend', 'b'],
    ['2025-09-16T13:52:53Z', '2025-09-16', 'DEFAULT', 'TRADING', 'BUY', 'FUND', 'Core S&P 500', 'IE00B5BMR087', 334480000, 5979400000000, -20, '', '', 'EUR', '', '', '', '', 'c']]);
  assert.equal(r.errors.length, 0);
  near(r.transactions[0].quantity, 0.008457);
  near(r.transactions[0].price, 591.2);
  near(r.transactions[1].quantity, 0.033448); // no description: scale found from the amount
  near(r.transactions[1].price, 597.94);
  near(r.dividends[0].amount, 0.03);
});

test('Trade Republic: BENEFITS_SAVEBACK is a cash reward paired with its own BUY', () => {
  const H = ['datetime', 'date', 'account_type', 'category', 'type', 'asset_class', 'name', 'symbol', 'shares', 'price', 'amount', 'fee', 'tax', 'currency', 'original_amount', 'original_currency', 'fx_rate', 'description', 'transaction_id'];
  const r = C.normalizeRows([H,
    ['2026-11-01T06:14:48Z', '2026-11-01', 'DEFAULT', 'CASH', 'BENEFITS_SAVEBACK', 'FUND', 'Physical Gold USD (Acc)', 'IE00B579F325', '', '', 11860000, '', -2.25, 'EUR', '', '', '', 'Cash reward allocation x', 'a'],
    ['2026-11-02T09:27:49Z', '2026-11-02', 'DEFAULT', 'TRADING', 'BUY', 'FUND', 'Physical Gold USD (Acc)', 'IE00B579F325', 287740000, 3339800000000, -9.61, '', '', 'EUR', '', '', '', 'Savings plan execution, quantity: 0.028774', 'b']]);
  assert.equal(r.errors.length, 0);
  assert.equal(r.savebacks.length, 1);
  near(r.savebacks[0].gross, 11.86);
  near(r.savebacks[0].tax, 2.25);
  near(r.savebacks[0].net, 9.61);
  assert.equal(r.savebacks[0].buy, r.transactions[0]);
  const { positions } = C.calculatePositions(r.transactions, { IE00B579F325: { price: 400, currency: 'EUR' } });
  const s = C.savebackSummary(r.savebacks, positions);
  near(s.value, 0.028774 * 400);
  near(s.gain, 0.028774 * 400 - 9.61);
  assert.equal(s.unmatched, 0);
  // the saveback's purchase costs 9.61 but is not capital invested
  near(positions[0].totalCost, 9.61);
  near(positions[0].capital, 0);
  near(C.calculatePositions(r.transactions, {}).summary.investedCapital, 0);
  near(C.capitalSeries(r.transactions)[0].capital, 0);
});

test('prices: precio_gf (GOOGLEFINANCE) first, precio_actual (Apps Script) as fallback', () => {
  const r = C.normalizePrices([
    ['name', 'isin', 'ticker', 'precio_gf', 'precio_actual', 'divisa', 'fecha_precio'],
    ['MercadoLibre', 'US58733R1023', 'MLB1', 1364.2, 1342.4, 'EUR', '2026-12-10'],
    ['Core S&P 500', 'IE00B5BMR087', 'SXR8', '#N/A', 721.93, 'EUR', '2026-12-10'],
    ['Apple', 'US0378331005', '', '', 322.475, 'EUR', '2026-12-10']]);
  assert.equal(r.errors.length, 0);
  near(r.prices.US58733R1023.price, 1364.2);
  near(r.prices.IE00B5BMR087.price, 721.93);
  near(r.prices.US0378331005.price, 322.475);
});

test('prices: a second header row further down sets the columns of the rows below it', () => {
  const r = C.normalizePrices([
    ['isin', 'ticker', 'precio_actual', 'fecha_precio'],
    ['IE00B4L5Y983', 'EUNL', 93.4, '2026-03-20'],
    ['name', 'isin', 'ticker', 'precio_googlefinance', 'precio_actual', 'divisa', 'fecha_precio'],
    ['Apple', 'US0378331005', '', '', 322.475, 'EUR', '2026-12-10'],
    ['MSCI World', 'IE00BJ0KDQ92', 'XDWD', 152.85, 140.6875, 'EUR', '2026-12-10'],
    ['Core S&P', 'IE00B5BMR087', 'SXR8', '#N/A', 721.93, 'EUR', '2026-12-10']]);
  assert.equal(r.errors.length, 0);
  near(r.prices.IE00B4L5Y983.price, 93.4);
  near(r.prices.US0378331005.price, 322.475);
  near(r.prices.IE00BJ0KDQ92.price, 152.85);
  near(r.prices.IE00B5BMR087.price, 721.93);
  assert.equal(r.prices.XDWD.currency, 'EUR');
});

test('DEGIRO transactions export adapter', () => {
  const H = ['Fecha', 'Hora', 'Producto', 'ISIN', 'Bolsa de referencia', 'Centro de ejecución', 'Número', 'Precio', '', 'Valor local', '', 'Valor EUR', 'Tipo de cambio', 'Comisión AutoFX', 'Costes de transacción y/o externos EUR', 'Total EUR', 'ID Orden'];
  const r = C.normalizeRows([H,
    ['09-11-2026', '13:50', 'NEWPRINCES S.P.A.', 'IT0005385213', 'MIL', 'MTAA', -72, '26.0000', 'EUR', '1,872.00', 'EUR', '1,872.00', '0.0000', '0.00', '-4.90', '1,867.10', 'a'],
    ['16-09-2026', '10:00', 'NEWPRINCES S.P.A.', 'IT0005385213', 'MIL', 'MTAA', 32, '17.2000', 'EUR', '-550.40', 'EUR', '-550.40', '0.0000', '0.00', '-4.90', '-555.30', 'b'],
    ['22-05-2026', '09:35', 'NEWPRINCES S.P.A.', 'IT0005385213', 'MIL', 'MTAA', 40, '15.8000', 'EUR', '-632.00', 'EUR', '-632.00', '0.0000', '0.00', '-4.90', '-636.90', 'c']]);
  assert.equal(r.errors.length, 0);
  assert.equal(r.transactions.length, 3);
  const [sell, buy2, buy1] = r.transactions;
  assert.equal(sell.type, 'sell');
  assert.equal(sell.date, '2026-11-09');
  assert.equal(sell.time, '13:50');
  near(sell.quantity, 72);
  near(sell.price, 26);
  near(sell.amount, 1872);
  near(sell.fee, 4.9);
  assert.equal(buy1.type, 'buy');
  near(buy1.amount, 632);
  near(buy2.price, 17.2);
  const { positions, summary } = C.calculatePositions(r.transactions, {});
  assert.equal(positions[0].open, false);
  near(positions[0].realized, 1872 - 4.9 - (632 + 550.4 + 9.8)); // sold all 72: proceeds net of costs - total cost
  near(summary.realized, positions[0].realized);
});

test('DEGIRO export: foreign currencies, GBX and thousands separator in Número', () => {
  const H = ['Fecha', 'Hora', 'Producto', 'ISIN', 'Bolsa de referencia', 'Centro de ejecución', 'Número', 'Precio', '', 'Valor local', '', 'Valor EUR', 'Tipo de cambio', 'Comisión AutoFX', 'Costes de transacción y/o externos EUR', 'Total EUR', 'ID Orden'];
  const r = C.normalizeRows([H,
    ['09-12-2026', '21:22', 'KOSMOS ENERGY LTD.', 'US5006881065', 'NSY', 'XNYS', '219', '1.5000', 'USD', '-328.50', 'USD', '-302.46', '1.0861', '-0.76', '-2.00', '-305.22', 'a'],
    ['24-11-2026', '16:29', 'GULF MARINE SERVICES PLC', 'GB00BJVWTM27', 'LSE', 'XLON', '4,573', '16.3000', 'GBX', '-74,539.90', 'GBX', '-890.88', '83.6701', '-2.23', '-4.90', '-898.01', 'b']]);
  assert.equal(r.errors.length, 0);
  near(r.transactions[0].amount, 302.46);
  near(r.transactions[0].fee, 2.76);
  near(r.transactions[1].quantity, 4573);
  near(r.transactions[1].price, 890.88 / 4573);
  near(r.transactions[1].amount + r.transactions[1].fee, 898.01);
});

test('prices: a row with ISIN but empty price is skipped without an error; unreadable text still is one', () => {
  const r = C.normalizePrices([
    ['instrumento', 'isin', 'ticker', 'precio_actual'],
    ['NEWPRINCES S.P.A.', 'IT0005385213', '', ''],
    ['ALANTRA PARTNERS, S.A.', 'ES0126501131', 'BME:ALNT', 8.9],
    ['ROTO', 'US0000000001', 'X', 'abc']]);
  assert.equal(r.errors.length, 1);
  assert.equal(r.errors[0].row, 4);
  assert.equal(r.prices.IT0005385213, undefined);
  near(r.prices.ES0126501131.price, 8.9);
});

test('positions: fees paid add up over buys and sells, also when the position is closed', () => {
  const r = C.normalizeRows([
    ['Fecha', 'Hora', 'Producto', 'ISIN', 'Bolsa de referencia', 'Centro de ejecución', 'Número', 'Precio', '', 'Valor local', '', 'Valor EUR', 'Tipo de cambio', 'Comisión AutoFX', 'Costes de transacción y/o externos EUR', 'Total EUR', 'ID Orden'],
    ['01-02-2026', '10:00', 'X', 'US0000000001', 'NSY', 'XNYS', '10', '10', 'USD', '-100', 'USD', '-90', '1.1', '-0.5', '-2', '-92.5', 'a'],
    ['01-03-2026', '10:00', 'X', 'US0000000001', 'NSY', 'XNYS', '-10', '12', 'USD', '120', 'USD', '110', '1.1', '-0.5', '-2', '107.5', 'b']]);
  const p = C.calculatePositions(r.transactions, {}).positions[0];
  near(p.fees, 5);
  assert.equal(p.open, false);
});

test('TradingView chart URL from ticker or instrument key', () => {
  const url = (s) => `https://www.tradingview.com/chart/?symbol=${s}`;
  assert.equal(C.tradingViewUrl('NASDAQ:NOVA', 'X'), url('NASDAQ%3ANOVA'));
  assert.equal(C.tradingViewUrl('EPA:DELTA'), url('EURONEXT%3ADELTA'));
  assert.equal(C.tradingViewUrl('CURRENCY:BTCUSD'), url('BTCUSD'));
  assert.equal(C.tradingViewUrl('', 'NASDAQ:NOVA'), url('NASDAQ%3ANOVA'));
  assert.equal(C.tradingViewUrl('EUNL', 'IE00B4L5Y983'), url('EUNL'));
  assert.equal(C.tradingViewUrl('', 'IE00B4L5Y983'), null);
  assert.equal(C.tradingViewUrl('', 'EFECTIVO-EUR'), null);
  assert.equal(C.tradingViewUrl('', 'ACME WORLD'), null);
});

test('Quantfury: gains from partial sales of positions still open are kept apart', () => {
  const n = C.normalizeRows([QF_HEADER,
    ['2026-01-01 10:00', 1, 'Abierta', 'NVO', 'USD', 'Compra (apertura)', 10, 10, 100, 100, '', ''],
    ['2026-01-02 10:00', 1, 'Abierta', 'NVO', 'USD', 'Venta (reducción)', 5, 14, 50, 50, 20, 20],
    ['2026-01-01 10:00', 2, 'Cerrada', 'TEP', 'USD', 'Compra (apertura)', 10, 10, 100, 100, '', ''],
    ['2026-01-03 10:00', 2, 'Cerrada', 'TEP', 'USD', 'Venta (cierre)', 10, 11, 100, 100, 10, 10]]);
  const r = C.calculatePositions(n.transactions, {});
  near(r.summary.partialOpen, 20);
  near(r.summary.realized, 30);
  assert.equal(C.calculatePositions(C.normalizeRows([['fecha', 'operacion', 'instrumento', 'cantidad', 'precio', 'divisa'], ['2026-01-01', 'Compra', 'X', 1, 1, 'EUR']]).transactions, {}).summary.partialOpen, null);
});
