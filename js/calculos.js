/* Cálculos de cartera (coste medio ponderado). Funciona en navegador y en Node (tests). */
(function (root) {
  'use strict';

  const EPS = 1e-9;

  /** Parseo defensivo de números: 1234.5, "1.234,56", "1,234.56", "12,5 €". */
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (v == null) return NaN;
    let s = String(v).trim().replace(/[€$£\s]/g, '');
    if (!s) return NaN;
    const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
    if (c > -1 && p > -1) {
      s = c > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (c > -1) {
      s = (s.match(/,/g) || []).length > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
    }
    return /^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s) ? Number(s) : NaN;
  }

  function fechaValida(y, m, d) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  /** Devuelve 'AAAA-MM-DD' o null. Acepta ISO, dd/mm/aaaa y número de serie de Sheets. */
  function fecha(v) {
    if (typeof v === 'number' && isFinite(v)) {
      return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000).toISOString().slice(0, 10);
    }
    const s = String(v == null ? '' : v).trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m && fechaValida(+m[1], +m[2], +m[3])) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
    if (m && fechaValida(+m[3], +m[2], +m[1])) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return null;
  }

  function tipo(v) {
    const s = String(v == null ? '' : v).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (s === 'compra' || s === 'buy') return 'Compra';
    if (s === 'venta' || s === 'sell') return 'Venta';
    return null;
  }

  /**
   * Convierte filas crudas [Fecha, Tipo, Activo, ISIN, Cantidad, Precio, Importe, Comisión, Moneda]
   * en transacciones válidas. Las inválidas se devuelven en `errores` sin romper el resto.
   * `filaInicial` es el número de fila de la hoja de la primera fila (2 si hay cabecera).
   */
  function normalizarFilas(filas, filaInicial = 2) {
    const transacciones = [];
    const errores = [];
    (filas || []).forEach((r, i) => {
      const n = filaInicial + i;
      if (!r || r.every(c => c === '' || c == null)) return;
      const f = fecha(r[0]);
      const t = tipo(r[1]);
      const isin = String(r[3] == null ? '' : r[3]).trim().toUpperCase();
      const q = Math.abs(num(r[4]));
      const precio = num(r[5]);
      let importe = num(r[6]);
      let comision = num(r[7]);
      const moneda = String(r[8] || 'EUR').trim().toUpperCase() || 'EUR';
      let motivo = null;
      if (!f) motivo = 'fecha no válida';
      else if (!t) motivo = 'tipo debe ser Compra o Venta';
      else if (!isin) motivo = 'falta el ISIN';
      else if (!(q > 0)) motivo = 'cantidad no válida';
      else if (isNaN(importe) && isNaN(precio)) motivo = 'faltan precio e importe';
      if (motivo) { errores.push({ fila: n, motivo }); return; }
      if (isNaN(importe)) importe = q * precio;
      importe = Math.abs(importe);
      comision = isNaN(comision) ? 0 : Math.abs(comision);
      transacciones.push({
        fila: n, fecha: f, tipo: t, activo: String(r[2] || isin).trim(), isin,
        cantidad: q, precio: isNaN(precio) ? importe / q : precio, importe, comision, moneda,
      });
    });
    return { transacciones, errores };
  }

  /** Filas de Precios [ISIN, Ticker, Precio, Fecha] -> { ISIN: {ticker, precio, fecha} } */
  function normalizarPrecios(filas) {
    const precios = {};
    const errores = [];
    (filas || []).forEach((r, i) => {
      if (!r || r.every(c => c === '' || c == null)) return;
      const isin = String(r[0] == null ? '' : r[0]).trim().toUpperCase();
      if (!isin) return;
      const p = num(r[2]);
      if (!(p >= 0)) { errores.push({ fila: i + 2, motivo: `precio no válido para ${isin} (${r[2] ?? 'vacío'})` }); return; }
      precios[isin] = { ticker: String(r[1] || '').trim(), precio: p, fecha: r[3] ? fecha(r[3]) : null };
    });
    return { precios, errores };
  }

  function ordenar(transacciones) {
    return transacciones.slice().sort((a, b) =>
      a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1
        : (a.tipo === b.tipo ? a.fila - b.fila : a.tipo === 'Compra' ? -1 : 1));
  }

  /** Aplica una transacción al estado de una posición (coste medio ponderado). */
  function aplicar(pos, t, avisos) {
    if (t.tipo === 'Compra') {
      pos.costeTotal += t.importe + t.comision;
      pos.cantidad += t.cantidad;
    } else {
      let q = t.cantidad;
      let factor = 1;
      if (q > pos.cantidad + EPS) {
        avisos.push(`Fila ${t.fila}: venta de ${t.cantidad} ${t.isin} supera la cantidad en cartera (${pos.cantidad}). Se ajusta.`);
        q = pos.cantidad;
        factor = t.cantidad > 0 ? q / t.cantidad : 0;
      }
      const medio = pos.cantidad > EPS ? pos.costeTotal / pos.cantidad : 0;
      pos.realizado += (t.importe - t.comision) * factor - medio * q;
      pos.costeTotal -= medio * q;
      pos.cantidad -= q;
      if (pos.cantidad < EPS) { pos.cantidad = 0; pos.costeTotal = 0; }
    }
  }

  function nuevaPos(t) {
    return { isin: t.isin, activo: t.activo, moneda: t.moneda, cantidad: 0, costeTotal: 0, realizado: 0 };
  }

  /**
   * Devuelve { posiciones, resumen, avisos }.
   * posiciones: todas las que han existido (cantidad 0 = cerradas).
   */
  function calcularPosiciones(transacciones, precios) {
    precios = precios || {};
    const avisos = [];
    const mapa = new Map();
    for (const t of ordenar(transacciones)) {
      if (!mapa.has(t.isin)) mapa.set(t.isin, nuevaPos(t));
      const pos = mapa.get(t.isin);
      pos.activo = t.activo || pos.activo;
      aplicar(pos, t, avisos);
    }
    const posiciones = [...mapa.values()].map(p => {
      const abierta = p.cantidad > 0;
      const pr = precios[p.isin];
      const precioActual = pr ? pr.precio : null;
      const valor = abierta && precioActual != null ? p.cantidad * precioActual : null;
      const rent = valor != null ? valor - p.costeTotal : null;
      if (abierta && precioActual == null) avisos.push(`Sin precio actual para ${p.activo} (${p.isin}).`);
      return {
        ...p, abierta,
        costeMedio: abierta ? p.costeTotal / p.cantidad : 0,
        precioActual, valor, rentabilidad: rent,
        rentabilidadPct: rent != null && p.costeTotal > 0 ? rent / p.costeTotal : null,
        pesoPct: null,
      };
    });
    const conPrecio = posiciones.filter(p => p.valor != null);
    const valorTotal = conPrecio.reduce((s, p) => s + p.valor, 0);
    const costeConPrecio = conPrecio.reduce((s, p) => s + p.costeTotal, 0);
    conPrecio.forEach(p => { p.pesoPct = valorTotal > 0 ? p.valor / valorTotal : 0; });
    const monedas = new Set(transacciones.map(t => t.moneda));
    if (monedas.size > 1) avisos.push(`Hay varias monedas (${[...monedas].join(', ')}); los totales no se convierten.`);
    const rentabilidad = valorTotal - costeConPrecio;
    return {
      posiciones, avisos,
      resumen: {
        valorTotal,
        capitalInvertido: posiciones.reduce((s, p) => s + p.costeTotal, 0),
        rentabilidad,
        rentabilidadPct: costeConPrecio > 0 ? rentabilidad / costeConPrecio : null,
        realizado: posiciones.reduce((s, p) => s + p.realizado, 0),
        moneda: monedas.size === 1 ? [...monedas][0] : 'EUR',
      },
    };
  }

  /** Capital invertido acumulado (coste de lo que se tiene) al cierre de cada fecha con movimientos. */
  function serieCapital(transacciones) {
    const mapa = new Map();
    const puntos = [];
    for (const t of ordenar(transacciones)) {
      if (!mapa.has(t.isin)) mapa.set(t.isin, nuevaPos(t));
      aplicar(mapa.get(t.isin), t, []);
      let capital = 0;
      mapa.forEach(p => { capital += p.costeTotal; });
      if (puntos.length && puntos[puntos.length - 1].fecha === t.fecha) puntos[puntos.length - 1].capital = capital;
      else puntos.push({ fecha: t.fecha, capital });
    }
    return puntos;
  }

  const API = { num, fecha, tipo, normalizarFilas, normalizarPrecios, calcularPosiciones, serieCapital };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.Calculos = API;
})(typeof window !== 'undefined' ? window : globalThis);
