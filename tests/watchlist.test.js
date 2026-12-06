const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../js/watchlist.js');

const EXPORT = '###ACCIONES,NASDAQ:AAPL,NASDAQ:MSFT,BME:ITX,###ÍNDICES,TVC:SPX,BME:IBC,###CRIPTO,BINANCE:BTCUSDT,BINANCE:ETHUSDT';

test('watchlist: TradingView export in a single cell', () => {
  const { groups, ignored } = W.parse([[EXPORT]]);
  assert.deepEqual(groups.map(g => g.name), ['Acciones', 'Índices', 'Cripto']);
  assert.deepEqual(groups[0].symbols, ['NASDAQ:AAPL', 'NASDAQ:MSFT', 'BME:ITX']);
  assert.deepEqual(groups[2].symbols, ['BINANCE:BTCUSDT', 'BINANCE:ETHUSDT']);
  assert.equal(ignored.length, 0);
});

test('watchlist: same list spread over cells and rows gives the same result', () => {
  assert.deepEqual(W.parse([EXPORT.split(',')]).groups, W.parse([[EXPORT]]).groups);
  assert.deepEqual(W.parse(EXPORT.split(',').map(c => [c])).groups, W.parse([[EXPORT]]).groups);
});

test('watchlist: symbols without group, duplicates and junk', () => {
  const r = W.parse([['NASDAQ:AAPL,NASDAQ:AAPL,hola,###EMPTY,###X,NYSE:KO']]);
  assert.deepEqual(r.groups, [{ name: 'Lista', symbols: ['NASDAQ:AAPL'] }, { name: 'X', symbols: ['NYSE:KO'] }]);
  assert.deepEqual(r.ignored, ['hola']);
  assert.deepEqual(W.parse([]).groups, []);
});

test('watchlist: widget config', () => {
  const c = W.widgetConfig(W.parse([[EXPORT]]).groups, true);
  assert.equal(c.colorTheme, 'dark');
  assert.equal(c.symbolsGroups.length, 3);
  assert.deepEqual(c.symbolsGroups[1].symbols, [{ name: 'TVC:SPX' }, { name: 'BME:IBC' }]);
});
