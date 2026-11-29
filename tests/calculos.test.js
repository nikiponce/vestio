const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/calculos.js');

const cerca = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m || ''} esperado ${b}, obtenido ${a}`);
const fila = (f, t, q, p, c = 0, isin = 'X1') => [f, t, 'Activo ' + isin, isin, q, p, q * p, c, 'EUR'];
const calc = (filas, precios = { X1: { precio: 12 } }) => C.calcularPosiciones(C.normalizarFilas(filas).transacciones, precios);

test('parseo defensivo de números', () => {
  assert.equal(C.num('1.234,56'), 1234.56);
  assert.equal(C.num('1,234.56'), 1234.56);
  assert.equal(C.num('12,5 €'), 12.5);
  assert.equal(C.num(3.5), 3.5);
  assert.ok(isNaN(C.num('#N/A')));
  assert.ok(isNaN(C.num('')));
});

test('parseo de fechas', () => {
  assert.equal(C.fecha('2026-03-14'), '2026-03-14');
  assert.equal(C.fecha('14/03/2026'), '2026-03-14');
  assert.equal(C.fecha(46095), '2026-03-14'); // serie de Sheets
  assert.equal(C.fecha('2026-02-31'), null);
  assert.equal(C.fecha('basura'), null);
});

test('compra simple', () => {
  const { posiciones, resumen } = calc([fila('2026-01-01', 'Compra', 10, 10, 1)]);
  const p = posiciones[0];
  cerca(p.cantidad, 10);
  cerca(p.costeTotal, 101);
  cerca(p.costeMedio, 10.1);
  cerca(p.valor, 120);
  cerca(resumen.rentabilidad, 19);
  cerca(resumen.rentabilidadPct, 19 / 101);
});

test('dos compras: coste medio ponderado', () => {
  const { posiciones } = calc([
    fila('2026-01-01', 'Compra', 10, 10),
    fila('2026-02-01', 'Compra', 10, 20),
  ]);
  cerca(posiciones[0].costeMedio, 15);
  cerca(posiciones[0].costeTotal, 300);
});

test('venta parcial: realizado y coste restante', () => {
  const { posiciones, resumen } = calc([
    fila('2026-01-01', 'Compra', 10, 10),
    fila('2026-02-01', 'Compra', 10, 20),
    fila('2026-03-01', 'Venta', 5, 30, 1),
  ]);
  const p = posiciones[0];
  cerca(p.cantidad, 15);
  cerca(p.costeTotal, 225);        // 300 - 15*5
  cerca(p.realizado, 150 - 1 - 75); // 74
  cerca(resumen.realizado, 74);
});

test('venta total cierra la posición', () => {
  const { posiciones, resumen } = calc([
    fila('2026-01-01', 'Compra', 10, 10),
    fila('2026-02-01', 'Venta', 10, 15),
  ]);
  assert.equal(posiciones[0].abierta, false);
  cerca(posiciones[0].costeTotal, 0);
  cerca(resumen.realizado, 50);
  cerca(resumen.valorTotal, 0);
});

test('venta mayor que la cantidad: aviso y ajuste', () => {
  const r = calc([fila('2026-01-01', 'Compra', 5, 10), fila('2026-02-01', 'Venta', 8, 12)]);
  assert.ok(r.avisos.some(a => a.includes('supera')));
  assert.equal(r.posiciones[0].cantidad, 0);
});

test('mismo día: la compra se procesa antes que la venta', () => {
  const r = calc([fila('2026-01-01', 'Venta', 5, 12), fila('2026-01-01', 'Compra', 5, 10)]);
  assert.equal(r.avisos.length, 0);
  cerca(r.resumen.realizado, 10);
});

test('% cartera suma 100 y posiciones sin precio se avisan', () => {
  const filas = [fila('2026-01-01', 'Compra', 10, 10, 0, 'A'), fila('2026-01-01', 'Compra', 10, 10, 0, 'B'), fila('2026-01-01', 'Compra', 1, 10, 0, 'C')];
  const r = calc(filas, { A: { precio: 10 }, B: { precio: 30 } });
  const suma = r.posiciones.reduce((s, p) => s + (p.pesoPct || 0), 0);
  cerca(suma, 1);
  assert.ok(r.avisos.some(a => a.includes('Sin precio') && a.includes('C')));
});

test('filas inválidas se reportan sin romper el resto', () => {
  const { transacciones, errores } = C.normalizarFilas([
    fila('2026-01-01', 'Compra', 1, 10),
    ['fecha mala', 'Compra', 'X', 'X1', 1, 1, 1, 0, 'EUR'],
    ['2026-01-01', 'Regalo', 'X', 'X1', 1, 1, 1, 0, 'EUR'],
    ['2026-01-01', 'Compra', 'X', '', 1, 1, 1, 0, 'EUR'],
    ['', '', '', '', '', '', '', '', ''],
  ]);
  assert.equal(transacciones.length, 1);
  assert.deepEqual(errores.map(e => e.fila), [3, 4, 5]);
});

test('importe y comisión por defecto; cantidad siempre positiva', () => {
  const { transacciones } = C.normalizarFilas([['2026-01-01', 'compra', 'X', 'x1', -2, 5, '', '', '']]);
  assert.equal(transacciones[0].cantidad, 2);
  assert.equal(transacciones[0].importe, 10);
  assert.equal(transacciones[0].comision, 0);
  assert.equal(transacciones[0].isin, 'X1');
  assert.equal(transacciones[0].moneda, 'EUR');
});

test('precios: formato inválido genera error', () => {
  const { precios, errores } = C.normalizarPrecios([['a1', 'T', 10.5, ''], ['B2', 'T', '#N/A', '']]);
  assert.equal(precios.A1.precio, 10.5);
  assert.equal(errores.length, 1);
});

test('serie de capital acumulado', () => {
  const t = C.normalizarFilas([
    fila('2026-01-01', 'Compra', 10, 10),
    fila('2026-02-01', 'Compra', 10, 20),
    fila('2026-03-01', 'Venta', 10, 30),
  ]).transacciones;
  const s = C.serieCapital(t);
  assert.deepEqual(s.map(p => p.fecha), ['2026-01-01', '2026-02-01', '2026-03-01']);
  cerca(s[0].capital, 100);
  cerca(s[1].capital, 300);
  cerca(s[2].capital, 150);
});

test('datos de ejemplo se procesan sin errores', () => {
  global.window = {};
  require('../js/datos.js');
  const d = global.window.DATOS_EJEMPLO;
  const { transacciones, errores } = C.normalizarFilas(d.transacciones);
  assert.equal(errores.length, 0);
  const { precios } = C.normalizarPrecios(d.precios);
  const r = C.calcularPosiciones(transacciones, precios);
  assert.equal(r.avisos.length, 0);
  assert.ok(r.resumen.valorTotal > 0);
});
