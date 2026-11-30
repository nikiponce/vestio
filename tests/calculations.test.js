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
    ['2025-10-23 9:05', 108, 'Cerrada', 'NKE', 'USD', 'Compra (apertura)', '143.885', '69.50', '10.00', '10.00', '', ''],
    ['2025-10-23 14:31', 108, 'Cerrada', 'NKE', 'USD', 'Venta (cierre)', '143.885', '68.80', '10.00', '10.00', '-0.10', '-0.10'],
  ]);
  assert.equal(r.errors.length, 0);
  const [c, v] = r.transactions;
  assert.equal(c.type, 'buy'); assert.equal(v.type, 'sell');
  assert.equal(c.isin, 'NKE');
  assert.equal(c.time, '09:05');
  near(c.quantity, 0.143885);          // mangled "143.885" -> 0.143885
  near(v.amount, 9.90);               // sale: amount (cost) + pnl = proceeds
  const pos = C.calculatePositions(r.transactions, {}).positions[0];
  near(pos.realized, -0.10);          // matches Quantfury's pnl
  assert.equal(pos.open, false);
});

test('Quantfury: price turned into a date by Sheets is deduced from the amount', () => {
  const r = C.normalizeRows([QF_HEADER,
    ['2026-09-08 15:57', 33, 'Cerrada', 'TME', 'USD', 'Compra (apertura)', '18.541.409', '46.273,00 €', '150.00', '150.00', '', ''],
  ]);
  near(r.transactions[0].quantity, 18.541409);
  near(r.transactions[0].price, 150 / 18.541409);
});

test('Quantfury: crypto with 8 decimals', () => {
  const r = C.normalizeRows([QF_HEADER,
    ['2025-10-16 9:34', 110, 'Cerrada', 'BTC/USDT', 'USDT', 'Compra (apertura)', '9.063', '110339.01', '10.00', '10.00', '', ''],
  ]);
  near(r.transactions[0].quantity, 0.00009063);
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
    ['instrumento', 'ticker', 'precio_actual', 'fecha_precio'], ['NKE', 'NKE', 70.5, '']]);
  assert.equal(prices.NKE.price, 70.5);
  const p2 = C.normalizePrices([['isin', 'instrumento', 'precio_actual'], ['ie1', 'Fondo', 5]]).prices;
  assert.equal(p2.IE1.price, 5);
  assert.equal(p2.FONDO.price, 5);
});

test('Quantfury: prefers 6 decimals even if another scale also matches the amount (CA case)', () => {
  const r = C.normalizeRows([QF_HEADER,
    ['2026-01-20 15:09', 101, 'Cerrada', 'CA', 'EUR', 'Compra (apertura)', '3.633.721', '13.760,00 €', '50.00', '58.63', '', ''],
  ]);
  near(r.transactions[0].quantity, 3.633721);
  near(r.transactions[0].price, 13.76);
});

test('prices: "nombre / ticker / precio actual" headers and ticker with exchange', () => {
  const { prices, errors } = C.normalizePrices([
    ['nombre', 'ticker', 'precio actual'],
    ['NVIDIA', 'NASDAQ:NVDA', 180.5],
    ['Carrefour', 'EPA:CA', '15,20'],
  ]);
  assert.equal(errors.length, 0);
  assert.equal(prices.NVDA.price, 180.5);   // ticker without the exchange
  assert.equal(prices.NVIDIA.price, 180.5); // name
  assert.equal(prices['EPA:CA'].price, 15.2);
  assert.equal(prices.CA.price, 15.2);
});

test('Sheets API: quantities as integers without decimals (BTC is not 9063)', () => {
  const r = C.normalizeRows([QF_HEADER,
    ['2025-10-16 9:34', 110, 'Cerrada', 'BTC/USDT', 'USDT', 'Compra (apertura)', 9063, 110339.01, 10, 10, '', ''],
    ['2026-01-07 15:10', 1, 'Abierta', 'NVO', 'USD', 'Compra (apertura)', 1040763, 57.65, 60, 60, '', ''],
    ['2026-01-20 15:09', 101, 'Abierta', 'CA', 'EUR', 'Compra (apertura)', 3633721, 13760, 50, 58.63, '', ''],
    ['2026-09-08 15:57', 33, 'Abierta', 'TME', 'USD', 'Compra (apertura)', 18541409, 46273, 150, 150, '', ''],
  ]);
  const [btc, nvo, ca, tme] = r.transactions;
  near(btc.quantity, 0.00009063);
  near(nvo.quantity, 1.040763);
  near(ca.quantity, 3.633721);
  near(ca.price, 13.76);
  near(tme.quantity, 18.541409);   // lost price: deduced from the amount
});

test('legitimate integer quantities are left alone', () => {
  const r = C.normalizeRows([COMMON_HEADER, ['2026-01-01', 'X', 'X1', 'EUR', 'Compra', 2000, 5, 10000, 0]]);
  near(r.transactions[0].quantity, 2000);
  assert.equal(r.warnings.length, 0);
});

// ---------- Trade Republic y prices en otra divisa ----------

const TR_HEADER = ['Fecha', 'Ticker (Google Finance)', 'Tipo', 'Importe operación (€)', 'Precio (€)', 'Comisión (€)'];
const TR_ROWS = [TR_HEADER,
  ['16/07/2026', 'NASDAQ:ASTS', 'Compra', '600,00 €', '51,90 €', '1,00 €'],
  ['04/08/2026', 'NASDAQ:ASTS', 'Venta', '200,00 €', '61,30 €', '1,00 €'],
  ['20/08/2026', 'NASDAQ:ASTS', 'Compra', '300,00 €', '54,70 €', '1,00 €'],
];

test('Trade Republic: no quantity column, deduced from amount / price', () => {
  const r = C.normalizeRows(TR_ROWS);
  assert.equal(r.errors.length, 0);
  assert.equal(r.warnings.length, 0);
  const [c1, v, c2] = r.transactions;
  assert.equal(c1.date, '2026-07-16');
  assert.equal(c1.isin, 'NASDAQ:ASTS');
  assert.equal(c1.currency, 'EUR');
  near(c1.quantity, 600 / 51.9);
  near(c1.fee, 1);
  near(v.quantity, 200 / 61.3);
  near(c2.amount, 300);
});

test('Trade Republic: same values when the API returns numbers', () => {
  const r = C.normalizeRows([TR_HEADER, ['16/07/2026', 'NASDAQ:ASTS', 'Compra', 600, 51.9, 1]]);
  near(r.transactions[0].quantity, 600 / 51.9);
});

test('Trade Republic: average cost and realized result with fees', () => {
  const { positions } = C.calculatePositions(C.normalizeRows(TR_ROWS).transactions, {});
  const p = positions[0];
  const q1 = 600 / 51.9, qv = 200 / 61.3, q2 = 300 / 54.7;
  const medio = 601 / q1;
  near(p.realized, 199 - medio * qv);
  near(p.quantity, q1 - qv + q2);
  near(p.totalCost, 601 - medio * qv + 301);
});

test('currency deduced from the ticker', () => {
  assert.equal(C.currencyFromTicker('NASDAQ:ASTS'), 'USD');
  assert.equal(C.currencyFromTicker('EPA:CA'), 'EUR');
  assert.equal(C.currencyFromTicker('CURRENCY:BTCUSD'), 'USD');
  assert.equal(C.currencyFromTicker('CURRENCY:HYPEUSD'), 'USD');
  assert.equal(C.currencyFromTicker('ASTS'), null);
});

test('USD price of a EUR position: converted with CURRENCY:USDEUR', () => {
  const tx = C.normalizeRows([TR_HEADER, ['16/07/2026', 'NASDAQ:ASTS', 'Compra', 500, 50, 0]]).transactions;
  const { prices } = C.normalizePrices([['nombre', 'ticker', 'precio actual'],
    ['ASTS', 'NASDAQ:ASTS', 66], ['USD/EUR', 'CURRENCY:USDEUR', 0.9]]);
  const r = C.calculatePositions(tx, prices);
  near(r.positions[0].currentPrice, 59.4);
  near(r.summary.totalValue, 10 * 59.4);
  assert.equal(r.warnings.length, 0);
  // also with the inverse rate
  const inv = C.normalizePrices([['nombre', 'ticker', 'precio actual'], ['ASTS', 'NASDAQ:ASTS', 66], ['x', 'CURRENCY:EURUSD', 1 / 0.9]]).prices;
  near(C.calculatePositions(tx, inv).positions[0].currentPrice, 59.4);
});

test('without the rate it is not valued and a warning is raised (better than a wrong value)', () => {
  const tx = C.normalizeRows([TR_HEADER, ['16/07/2026', 'NASDAQ:ASTS', 'Compra', 500, 50, 0]]).transactions;
  const { prices } = C.normalizePrices([['nombre', 'ticker', 'precio actual'], ['ASTS', 'NASDAQ:ASTS', 66]]);
  const r = C.calculatePositions(tx, prices);
  assert.equal(r.positions[0].value, null);
  assert.ok(r.warnings.some(a => a.includes('CURRENCY:USDEUR')));
});

test('Quantfury unchanged: USDT priced in USD and EUR on a European exchange need no rate', () => {
  const tx = C.normalizeRows([QF_HEADER,
    ['2026-01-01 10:00', 1, 'Abierta', 'BTC/USDT', 'USDT', 'Compra (apertura)', 100000, 100000, 100, 100, '', ''],
    ['2026-01-01 10:00', 2, 'Abierta', 'CA', 'EUR', 'Compra (apertura)', 10000000, 10, 100, 110, '', ''],
  ]).transactions;
  const { prices } = C.normalizePrices([['nombre', 'ticker', 'precio actual'],
    ['BTC/USDT', 'CURRENCY:BTCUSD', 120000], ['CA', 'EPA:CA', 12]]);
  const r = C.calculatePositions(tx, prices);
  assert.equal(r.warnings.filter(a => a.includes('Falta el cambio')).length, 0);
  near(r.positions.find(p => p.isin === 'BTC/USDT').value, 120);
  near(r.positions.find(p => p.isin === 'CA').value, 120 * 1.1);
});

// ---------- DEGIRO: positions snapshot ----------

const DEGIRO_ROWS = [
  ['Producto', 'Symbol/ISIN', 'Cantidad', 'Precio de', 'Valor local', '', 'Valor en EUR'],
  ['CASH & CASH FUND & FTX CASH (EUR)', '', '', '', 'EUR', '1608,15', '1608,15'],
  ['CASH & CASH FUND & FTX CASH (USD)', '', '', '', 'USD', '-0,00', '-0,00'],
  ['ALANTRA PARTNERS', 'ES0126501131', '185', '8,82', 'EUR', '1631,70', '1631,70'],
  ['GLENCORE PLC', 'JE00B4T3BW64', '178', '465,85', 'GBX', '82921,30', '993,23'],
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
  assert.deepEqual(r.positions.map(p => p.asset), ['Efectivo (EUR)', 'ALANTRA PARTNERS', 'GLENCORE PLC']); // zero USD cash excluded
  near(r.summary.totalValue, 1608.15 + 1631.70 + 993.23);
  const glen = r.positions[2];
  assert.equal(glen.isin, 'JE00B4T3BW64');
  near(glen.quantity, 178);
  near(glen.currentPrice, 993.23 / 178);  // in EUR, not pence
  assert.equal(glen.originCurrency, 'GBX');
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
  const r = C.positionsFromSnapshot([DEGIRO_ROWS[0], ['GLENCORE PLC', 'JE00B4T3BW64', 178, 465.85, 'GBX', 82921.3, 993.23]]);
  near(r.summary.totalValue, 993.23);
});

test('Trade Republic: "Producto" column gives the asset name and "Ticker" is the key', () => {
  const r = C.normalizeRows([
    ['Fecha', 'Producto', 'Ticker', 'Tipo', 'Importe operación (€)', 'Precio (€)', 'Comisión (€)'],
    ['16/07/2026', 'Asts', 'NASDAQ:ASTS', 'Compra', '600.00 €', '51.90 €', '1.00 €'],
    ['04/08/2026', 'Asts', 'NASDAQ:ASTS', 'Venta', '200.00 €', '61.30 €', '1.00 €'],
  ]);
  assert.equal(r.errors.length, 0);
  assert.equal(r.warnings.length, 0);
  assert.equal(r.transactions[0].asset, 'Asts');
  assert.equal(r.transactions[0].isin, 'NASDAQ:ASTS');
  near(r.transactions[0].quantity, 600 / 51.9);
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
