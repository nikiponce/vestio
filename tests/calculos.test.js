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

// ---------- Formatos por cabecera: común y Quantfury ----------

const CAB_COMUN = ['fecha_utc', 'instrumento', 'isin', 'divisa', 'operacion', 'cantidad', 'precio', 'importe_divisa', 'comision'];
const CAB_QF = ['fecha_utc', 'id_posicion', 'estado_posicion', 'instrumento', 'divisa', 'operacion', 'cantidad', 'precio',
  'importe_divisa', 'importe_usd', 'pnl_realizado_divisa', 'pnl_realizado_usd'];

test('formato común: cabeceras en otro orden y número de fila', () => {
  const r = C.normalizarFilas([
    ['isin', 'operacion', 'fecha_utc', 'cantidad', 'precio', 'divisa', 'instrumento'],
    ['IE00B4L5Y983', 'Compra', '2026-01-01', 2, 10, 'EUR', 'MSCI World'],
    ['IE00B4L5Y983', 'Regalo', '2026-01-02', 2, 10, 'EUR', 'MSCI World'],
  ]);
  assert.equal(r.transacciones.length, 1);
  assert.equal(r.transacciones[0].activo, 'MSCI World');
  assert.equal(r.transacciones[0].importe, 20);
  assert.equal(r.errores[0].fila, 3); // la cabecera es la fila 1
});

test('Quantfury: operaciones con paréntesis y hora; la clave es el instrumento', () => {
  const r = C.normalizarFilas([CAB_QF,
    ['2025-10-23 9:05', 108, 'Cerrada', 'NKE', 'USD', 'Compra (apertura)', '143.885', '69.50', '10.00', '10.00', '', ''],
    ['2025-10-23 14:31', 108, 'Cerrada', 'NKE', 'USD', 'Venta (cierre)', '143.885', '68.80', '10.00', '10.00', '-0.10', '-0.10'],
  ]);
  assert.equal(r.errores.length, 0);
  const [c, v] = r.transacciones;
  assert.equal(c.tipo, 'Compra'); assert.equal(v.tipo, 'Venta');
  assert.equal(c.isin, 'NKE');
  assert.equal(c.hora, '09:05');
  cerca(c.cantidad, 0.143885);          // "143.885" dañado -> 0,143885
  cerca(v.importe, 9.90);               // venta: importe (coste) + pnl = lo cobrado
  const pos = C.calcularPosiciones(r.transacciones, {}).posiciones[0];
  cerca(pos.realizado, -0.10);          // coincide con el pnl de Quantfury
  assert.equal(pos.abierta, false);
});

test('Quantfury: precio convertido en fecha por Sheets se deduce del importe', () => {
  const r = C.normalizarFilas([CAB_QF,
    ['2026-09-08 15:57', 33, 'Cerrada', 'TME', 'USD', 'Compra (apertura)', '18.541.409', '46.273,00 €', '150.00', '150.00', '', ''],
  ]);
  cerca(r.transacciones[0].cantidad, 18.541409);
  cerca(r.transacciones[0].precio, 150 / 18.541409);
});

test('Quantfury: cripto con 8 decimales', () => {
  const r = C.normalizarFilas([CAB_QF,
    ['2025-10-16 9:34', 110, 'Cerrada', 'BTC/USDT', 'USDT', 'Compra (apertura)', '9.063', '110339.01', '10.00', '10.00', '', ''],
  ]);
  cerca(r.transacciones[0].cantidad, 0.00009063);
});

test('cantidades correctas no se tocan ni generan avisos', () => {
  const r = C.normalizarFilas([CAB_COMUN, ['2026-01-01', 'X', 'X1', 'EUR', 'Compra', '1.000', 12, 12, 0]]);
  assert.equal(r.avisos.length, 0);
  cerca(r.transacciones[0].cantidad, 1);
});

test('varias divisas: conversión a USD con el cambio implícito de importe_usd', () => {
  const r = C.normalizarFilas([CAB_QF,
    ['2026-01-01 10:00', 1, 'Abierta', 'AAA', 'USD', 'Compra (apertura)', '1.000.000', '100.00', '100.00', '100.00', '', ''],
    ['2026-01-01 10:00', 2, 'Abierta', 'BBB', 'EUR', 'Compra (apertura)', '1.000.000', '100.00', '100.00', '125.00', '', ''],
  ]);
  const calc = C.calcularPosiciones(r.transacciones, { AAA: { precio: 110 }, BBB: { precio: 110 } });
  assert.equal(calc.resumen.moneda, 'USD');
  cerca(calc.resumen.capitalInvertido, 225);
  cerca(calc.resumen.valorTotal, 110 + 110 * 1.25);
  const serie = C.serieCapital(r.transacciones, calc.resumen.tasas);
  cerca(serie[0].capital, 225);
});

test('precios: cabeceras y doble indexación por isin e instrumento', () => {
  const { precios } = C.normalizarPrecios([
    ['instrumento', 'ticker', 'precio_actual', 'fecha_precio'], ['NKE', 'NKE', 70.5, '']]);
  assert.equal(precios.NKE.precio, 70.5);
  const p2 = C.normalizarPrecios([['isin', 'instrumento', 'precio_actual'], ['ie1', 'Fondo', 5]]).precios;
  assert.equal(p2.IE1.precio, 5);
  assert.equal(p2.FONDO.precio, 5);
});

test('Quantfury: prefiere 6 decimales aunque otra escala también cuadre con el importe (caso CA)', () => {
  const r = C.normalizarFilas([CAB_QF,
    ['2026-01-20 15:09', 101, 'Cerrada', 'CA', 'EUR', 'Compra (apertura)', '3.633.721', '13.760,00 €', '50.00', '58.63', '', ''],
  ]);
  cerca(r.transacciones[0].cantidad, 3.633721);
  cerca(r.transacciones[0].precio, 13.76);
});

test('precios: cabeceras "nombre / ticker / precio actual" y ticker con bolsa', () => {
  const { precios, errores } = C.normalizarPrecios([
    ['nombre', 'ticker', 'precio actual'],
    ['NVIDIA', 'NASDAQ:NVDA', 180.5],
    ['Carrefour', 'EPA:CA', '15,20'],
  ]);
  assert.equal(errores.length, 0);
  assert.equal(precios.NVDA.precio, 180.5);   // ticker sin la bolsa
  assert.equal(precios.NVIDIA.precio, 180.5); // nombre
  assert.equal(precios['EPA:CA'].precio, 15.2);
  assert.equal(precios.CA.precio, 15.2);
});

test('API de Sheets: cantidades como número entero sin decimales (BTC no son 9063)', () => {
  const r = C.normalizarFilas([CAB_QF,
    ['2025-10-16 9:34', 110, 'Cerrada', 'BTC/USDT', 'USDT', 'Compra (apertura)', 9063, 110339.01, 10, 10, '', ''],
    ['2026-01-07 15:10', 1, 'Abierta', 'NVO', 'USD', 'Compra (apertura)', 1040763, 57.65, 60, 60, '', ''],
    ['2026-01-20 15:09', 101, 'Abierta', 'CA', 'EUR', 'Compra (apertura)', 3633721, 13760, 50, 58.63, '', ''],
    ['2026-09-08 15:57', 33, 'Abierta', 'TME', 'USD', 'Compra (apertura)', 18541409, 46273, 150, 150, '', ''],
  ]);
  const [btc, nvo, ca, tme] = r.transacciones;
  cerca(btc.cantidad, 0.00009063);
  cerca(nvo.cantidad, 1.040763);
  cerca(ca.cantidad, 3.633721);
  cerca(ca.precio, 13.76);
  cerca(tme.cantidad, 18.541409);   // precio perdido: se deduce del importe
});

test('cantidades enteras legítimas no se tocan', () => {
  const r = C.normalizarFilas([CAB_COMUN, ['2026-01-01', 'X', 'X1', 'EUR', 'Compra', 2000, 5, 10000, 0]]);
  cerca(r.transacciones[0].cantidad, 2000);
  assert.equal(r.avisos.length, 0);
});
