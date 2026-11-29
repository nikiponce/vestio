/* Cálculos de cartera (coste medio ponderado). Funciona en navegador y en Node (tests).

   Formatos de entrada (se detectan por las cabeceras de la fila 1, no por la posición):
   - Común:     fecha_utc, instrumento, isin, divisa, operacion, cantidad, precio, importe_divisa, comision
   - Quantfury: fecha_utc, id_posicion, estado_posicion, instrumento, divisa, operacion, cantidad, precio,
                importe_divisa, importe_usd, pnl_realizado_divisa, pnl_realizado_usd
   - Antiguo:   Fecha, Tipo, Activo, ISIN, Cantidad, Precio, Importe, Comisión, Moneda (también sin cabecera)
   La clave de cada posición es isin || instrumento (se guarda en t.isin). */
(function (root) {
  'use strict';

  const EPS = 1e-9;
  const TOL = 0.03; // tolerancia al comprobar cantidad × precio ≈ importe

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

  /** Devuelve 'AAAA-MM-DD' o null. Acepta ISO (con hora opcional), dd/mm/aaaa y número de serie de Sheets. */
  function fecha(v) {
    if (typeof v === 'number' && isFinite(v)) {
      return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000).toISOString().slice(0, 10);
    }
    const s = String(v == null ? '' : v).trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m && fechaValida(+m[1], +m[2], +m[3])) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
    if (m && fechaValida(+m[3], +m[2], +m[1])) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return null;
  }

  /** 'HH:MM' si la fecha trae hora, si no '00:00'. */
  function hora(v) {
    const m = String(v == null ? '' : v).match(/[ T](\d{1,2}):(\d{2})/);
    return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '00:00';
  }

  /** Acepta "Compra", "Venta", "Compra (apertura)", "Compra (adición)", "Venta (cierre)", "Venta (reducción)", buy/sell. */
  function tipo(v) {
    const s = String(v == null ? '' : v).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (/^(compra|buy)\b/.test(s)) return 'Compra';
    if (/^(venta|sell)\b/.test(s)) return 'Venta';
    return null;
  }

  // ---------- Cabeceras ----------

  function limpiar(h) {
    return String(h == null ? '' : h).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  const ALIAS_TR = {
    fecha: ['fecha', 'fecha_utc'], tipo: ['tipo', 'operacion'], activo: ['activo', 'nombre'],
    instrumento: ['instrumento', 'ticker', 'ticker_google_finance'], isin: ['isin'], cantidad: ['cantidad'], precio: ['precio'],
    importe: ['importe', 'importe_divisa', 'importe_operacion'], comision: ['comision', 'comisiones'], moneda: ['moneda', 'divisa'],
    importe_usd: ['importe_usd'], pnl: ['pnl_realizado_divisa'],
  };
  const ALIAS_PR = {
    isin: ['isin'], instrumento: ['instrumento', 'nombre'], ticker: ['ticker'],
    precio: ['precio_actual', 'precio'], fecha: ['fecha_precio', 'fecha'], divisa: ['divisa', 'moneda'],
  };
  // Divisa en la que cotiza cada bolsa de GOOGLEFINANCE (para precios sin columna divisa)
  const BOLSA_DIVISA = {
    NASDAQ: 'USD', NYSE: 'USD', NYSEARCA: 'USD', NYSEAMERICAN: 'USD', BATS: 'USD', OTCMKTS: 'USD',
    EPA: 'EUR', BIT: 'EUR', BME: 'EUR', ETR: 'EUR', FRA: 'EUR', AMS: 'EUR', EBR: 'EUR', ELI: 'EUR', HEL: 'EUR', VIE: 'EUR',
    SWX: 'CHF', TSE: 'CAD', TYO: 'JPY', HKG: 'HKD', STO: 'SEK', CPH: 'DKK',
  };

  /** "NASDAQ:ASTS" -> USD, "EPA:CA" -> EUR, "CURRENCY:BTCUSD" -> USD. null si no se puede deducir. */
  function divisaDeTicker(ticker) {
    const m = String(ticker || '').trim().toUpperCase().match(/^([A-Z]+):(.+)$/);
    if (!m) return null;
    if (m[1] === 'CURRENCY') return /^[A-Z]{4,}$/.test(m[2]) ? m[2].slice(-3) : null;
    return BOLSA_DIVISA[m[1]] || null;
  }

  const dolar = (d) => (d === 'USDT' || d === 'USDC' ? 'USD' : d);

  /** Cambio para pasar un precio de `de` a `a`, tomado de Precios (ticker CURRENCY:USDEUR o su inverso). null si falta. */
  function cambio(precios, de, a) {
    de = dolar(de); a = dolar(a);
    if (!de || !a || de === a) return 1;
    const directo = precios[de + a];
    if (directo && directo.precio > 0) return directo.precio;
    const inverso = precios[a + de];
    if (inverso && inverso.precio > 0) return 1 / inverso.precio;
    return null;
  }

  // Orden de columnas del formato antiguo, para hojas sin cabecera
  const LEGACY_TR = { fecha: 0, tipo: 1, activo: 2, isin: 3, cantidad: 4, precio: 5, importe: 6, comision: 7, moneda: 8 };
  const LEGACY_PR = { isin: 0, ticker: 1, precio: 2, fecha: 3 };

  function mapaCabecera(fila, alias) {
    if (!fila) return null;
    const hs = fila.map(limpiar);
    const idx = {};
    let n = 0;
    for (const [campo, nombres] of Object.entries(alias)) {
      const i = hs.findIndex(h => nombres.includes(h));
      if (i > -1) { idx[campo] = i; n++; }
    }
    return n >= 3 ? idx : null;
  }

  // ---------- Reparación de números dañados por la configuración regional ----------

  function cuadra(q, p, ref) {
    return q > 0 && p > 0 && ref > 0 && Math.abs(q * p - ref) / ref <= TOL;
  }

  /** Entero cuyos dígitos son la cantidad con la coma decimal perdida: texto "1.040.763" o número 1040763 (Sheets en es-ES). */
  function digitosPerdidos(raw) {
    if (typeof raw === 'number') return Number.isInteger(raw) && raw >= 1000 ? raw : null;
    const s = String(raw == null ? '' : raw).trim();
    return /^\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, '')) : null;
  }

  function candidatosCantidad(raw) {
    const out = [];
    const n = num(raw);
    if (!isNaN(n)) out.push(Math.abs(n));
    const d = digitosPerdidos(raw);
    if (d != null) for (let k = 0; k <= 9; k++) out.push(d / 10 ** k);
    return out;
  }

  /** Busca la lectura de cantidad y precio cuyo producto cuadra con `ref`. Devuelve null si no hay ninguna. */
  function reparar(qRaw, pRaw, ref, decimales) {
    if (!(ref > 0)) return null;
    const p0 = num(pRaw);
    const qs = candidatosCantidad(qRaw);
    const d = digitosPerdidos(qRaw);
    // cantidad × precio es invariante si se mueven ceros de uno a otro, así que se prueba primero la lectura
    // habitual (cantidad con `decimales` decimales) y solo después cualquier otra escala.
    const habitual = d != null ? [d / 10 ** decimales] : qs;
    if (!isNaN(p0)) {
      for (const lista of [habitual, qs]) {
        for (let j = 0; j <= 4; j++) { // primero el precio tal cual, luego dividido entre 10, 100…
          const p = p0 / 10 ** j;
          let mejor = null;
          for (const q of lista) {
            if (!cuadra(q, p, ref)) continue;
            const err = Math.abs(q * p - ref);
            if (!mejor || err < mejor.err) mejor = { q, p, err };
          }
          if (mejor) return { q: mejor.q, p: mejor.p };
        }
      }
    }
    // Precio irrecuperable (p. ej. Sheets lo convirtió en una fecha): se fía de la cantidad y se deduce el precio,
    // asumiendo `decimales` decimales (6 acciones, 8 cripto).
    if (d != null) {
      const q = d / 10 ** decimales;
      if (q > 0) return { q, p: ref / q };
    }
    return null;
  }

  // ---------- Normalización de filas ----------

  /**
   * Convierte filas crudas en transacciones válidas. Si la primera fila es una cabecera conocida se usa para
   * localizar las columnas; si no, se asume el orden del formato antiguo y la primera fila es la fila 2.
   * Devuelve { transacciones, errores, avisos }. Las filas inválidas no rompen el resto.
   */
  function normalizarFilas(filas, filaInicial = 2) {
    const transacciones = [];
    const errores = [];
    const avisos = [];
    filas = filas || [];
    const cab = mapaCabecera(filas[0], ALIAS_TR);
    const idx = cab || LEGACY_TR;
    const desde = cab ? 1 : 0;
    const base = cab ? 1 : filaInicial; // número de fila de la hoja = índice + base
    const g = (r, campo) => (idx[campo] != null ? r[idx[campo]] : undefined);
    let reparadas = 0;

    for (let i = desde; i < filas.length; i++) {
      const r = filas[i];
      const n = i + base;
      if (!r || r.every(c => c === '' || c == null)) continue;
      const f = fecha(g(r, 'fecha'));
      const t = tipo(g(r, 'tipo'));
      const instrumento = String(g(r, 'instrumento') == null ? '' : g(r, 'instrumento')).trim();
      const isinCol = String(g(r, 'isin') == null ? '' : g(r, 'isin')).trim();
      const clave = (isinCol || instrumento).toUpperCase();
      const activo = String(g(r, 'activo') || instrumento || isinCol).trim();
      const moneda = String(g(r, 'moneda') || 'EUR').trim().toUpperCase() || 'EUR';
      const pnl = num(g(r, 'pnl'));
      const importeUsd = num(g(r, 'importe_usd'));
      let q = Math.abs(num(g(r, 'cantidad')));
      let precio = num(g(r, 'precio'));
      let importeBruto = Math.abs(num(g(r, 'importe')));
      let comision = num(g(r, 'comision'));
      let motivo = null;
      if (!f) motivo = 'fecha no válida';
      else if (!t) motivo = 'tipo/operación debe ser Compra o Venta';
      else if (!clave) motivo = 'falta el ISIN o el instrumento';
      else if (isNaN(importeBruto) && isNaN(precio)) motivo = 'faltan precio e importe';
      else if (isNaN(q) && isNaN(importeBruto)) motivo = 'cantidad no válida';
      if (motivo) { errores.push({ fila: n, motivo }); continue; }

      // En Quantfury el importe de una venta es el coste de lo vendido; lo cobrado es importe + pnl.
      const esVentaConPnl = t === 'Venta' && !isNaN(pnl) && !isNaN(importeBruto);
      const ref = esVentaConPnl ? importeBruto + pnl : importeBruto;

      if (!isNaN(ref) && !cuadra(q, precio, ref)) {
        const rep = reparar(g(r, 'cantidad'), g(r, 'precio'), ref, instrumento.includes('/') ? 8 : 6);
        if (rep) { q = rep.q; precio = rep.p; reparadas++; }
        else if (!isNaN(q) && !isNaN(precio)) avisos.push(`Fila ${n}: cantidad × precio no cuadra con el importe (${clave}). Se usa el importe.`);
      }
      const qVacia = String(g(r, 'cantidad') == null ? '' : g(r, 'cantidad')).trim() === '';
      if (qVacia && !isNaN(ref) && precio > 0) q = ref / precio;
      if (!(q > 0)) { errores.push({ fila: n, motivo: 'cantidad no válida' }); continue; }

      const importe = !isNaN(ref) ? ref : q * precio;
      transacciones.push({
        fila: n, fecha: f, hora: hora(g(r, 'fecha')), tipo: t, activo, isin: clave, cantidad: q,
        precio: precio > 0 ? precio : importe / q, importe, comision: isNaN(comision) ? 0 : Math.abs(comision), moneda,
        importeBruto: isNaN(importeBruto) ? null : importeBruto, importeUsd: isNaN(importeUsd) ? null : Math.abs(importeUsd),
      });
    }
    if (reparadas) avisos.unshift(`${reparadas} filas tenían cantidad/precio dañados por el formato numérico de la hoja; se han reconstruido a partir del importe.`);
    return { transacciones, errores, avisos };
  }

  /** Filas de Precios -> { clave: {ticker, precio, fecha} }. Se indexa por ISIN y/o instrumento. */
  function normalizarPrecios(filas) {
    const precios = {};
    const errores = [];
    filas = filas || [];
    const cab = mapaCabecera(filas[0], ALIAS_PR);
    const idx = cab || LEGACY_PR;
    const desde = cab ? 1 : 0;
    const base = cab ? 1 : 2;
    const g = (r, campo) => (idx[campo] != null ? r[idx[campo]] : undefined);
    for (let i = desde; i < filas.length; i++) {
      const r = filas[i];
      if (!r || r.every(c => c === '' || c == null)) continue;
      // Se indexa por isin, instrumento/nombre, ticker y ticker sin bolsa ("NASDAQ:NVDA" -> "NVDA")
      const ticker = String(g(r, 'ticker') == null ? '' : g(r, 'ticker')).trim();
      const claves = [...new Set([g(r, 'isin'), g(r, 'instrumento'), ticker, ticker.split(':').pop()]
        .map(v => String(v == null ? '' : v).trim().toUpperCase()).filter(Boolean))];
      if (!claves.length) continue;
      const p = num(g(r, 'precio'));
      if (!(p >= 0)) { errores.push({ fila: i + base, motivo: `precio no válido para ${claves[0]} (${g(r, 'precio') ?? 'vacío'})` }); continue; }
      const divisa = String(g(r, 'divisa') || '').trim().toUpperCase() || divisaDeTicker(ticker);
      const pr = { ticker, precio: p, divisa, fecha: g(r, 'fecha') ? fecha(g(r, 'fecha')) : null };
      claves.forEach(c => { precios[c] = pr; });
    }
    return { precios, errores };
  }

  // ---------- Instantánea de posiciones (DEGIRO "Portfolio") ----------
  // Cabeceras: Producto, Symbol/ISIN, Cantidad, Precio de, Valor local (divisa), (importe local), Valor en EUR.
  // No es un historial: no hay fechas, compras ni coste, así que no se puede calcular rentabilidad.

  function cabeceraInstantanea(fila) {
    if (!fila) return null;
    const hs = fila.map(limpiar);
    const idx = { producto: hs.indexOf('producto'), isin: hs.indexOf('symbol_isin'), cantidad: hs.indexOf('cantidad'),
      divisa: hs.indexOf('valor_local'), valorEur: hs.indexOf('valor_en_eur') };
    return idx.producto > -1 && idx.isin > -1 && idx.valorEur > -1 ? idx : null;
  }

  function esInstantanea(filas) {
    return !!cabeceraInstantanea((filas || [])[0]);
  }

  /** Devuelve { posiciones, resumen, avisos, errores } con la misma forma que calcularPosiciones, sin datos de coste. */
  function posicionesDeInstantanea(filas) {
    const idx = cabeceraInstantanea(filas[0]);
    const errores = [];
    const posiciones = [];
    for (let i = 1; i < filas.length; i++) {
      const r = filas[i];
      if (!r || r.every(c => c === '' || c == null)) continue;
      const activo = String(r[idx.producto] == null ? '' : r[idx.producto]).trim();
      const isin = String(r[idx.isin] == null ? '' : r[idx.isin]).trim().toUpperCase();
      const divisa = idx.divisa > -1 ? String(r[idx.divisa] || '').trim().toUpperCase() : '';
      const valor = num(r[idx.valorEur]);
      const cantidad = idx.cantidad > -1 ? num(r[idx.cantidad]) : NaN;
      if (!activo || isNaN(valor)) { errores.push({ fila: i + 1, motivo: 'falta el producto o el valor en EUR' }); continue; }
      const esEfectivo = !isin;
      if (esEfectivo && Math.abs(valor) < 0.005) continue; // saldos de efectivo a cero
      posiciones.push({
        isin: isin || `EFECTIVO-${divisa || i}`, activo: esEfectivo ? `Efectivo (${divisa || 'EUR'})` : activo,
        moneda: 'EUR', monedaOrigen: divisa || 'EUR', abierta: true,
        cantidad: cantidad > 0 ? cantidad : null,
        precioActual: cantidad > 0 ? valor / cantidad : null, // ya en EUR (evita líos de GBX, AUD…)
        valor, costeTotal: null, costeMedio: null, realizado: null, rentabilidad: null, rentabilidadPct: null, pesoPct: null,
      });
    }
    const valorTotal = posiciones.reduce((s, p) => s + p.valor, 0);
    posiciones.forEach(p => { p.pesoPct = valorTotal > 0 ? p.valor / valorTotal : 0; });
    return {
      posiciones, errores,
      avisos: ['Esta cartera es una instantánea de posiciones (exportación "Portfolio"): los valores son los del día de la exportación y no hay coste, rentabilidad ni evolución. Para tenerlos hace falta la exportación de transacciones del bróker.'],
      resumen: { valorTotal, capitalInvertido: null, rentabilidad: null, rentabilidadPct: null, realizado: null, moneda: 'EUR', tasas: { EUR: 1 } },
    };
  }

  // ---------- Cálculo ----------

  function ordenar(transacciones) {
    return transacciones.slice().sort((a, b) =>
      a.fecha !== b.fecha ? (a.fecha < b.fecha ? -1 : 1)
        : (a.hora || '') !== (b.hora || '') ? ((a.hora || '') < (b.hora || '') ? -1 : 1)
          : a.tipo !== b.tipo ? (a.tipo === 'Compra' ? -1 : 1) : a.fila - b.fila);
  }

  /** Aplica una transacción al estado de una posición (coste medio ponderado). */
  function aplicar(pos, t, avisos) {
    if (t.tipo === 'Compra') {
      pos.costeTotal += t.importe + t.comision;
      pos.cantidad += t.cantidad;
    } else {
      let q = t.cantidad;
      let factor = 1;
      if (q > pos.cantidad * (1 + 1e-4) + 1e-5) {
        avisos.push(`Fila ${t.fila}: venta de ${t.cantidad} ${t.isin} supera la cantidad en cartera (${pos.cantidad}). Se ajusta.`);
        q = pos.cantidad;
        factor = t.cantidad > 0 ? q / t.cantidad : 0;
      } else if (q > pos.cantidad) q = pos.cantidad; // diferencia de redondeo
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
   * Moneda base y tipos de cambio. Si hay columna importe_usd (Quantfury) la base es USD y el cambio de cada
   * divisa es el implícito en su última operación (importe_usd / importe_divisa). Sin esa columna y con varias
   * monedas no se puede convertir: se avisa y se trata 1:1.
   */
  function calcularTasas(transacciones) {
    const avisos = [];
    const cuentas = {};
    transacciones.forEach(t => { cuentas[t.moneda] = (cuentas[t.moneda] || 0) + 1; });
    const monedas = Object.keys(cuentas).sort((a, b) => cuentas[b] - cuentas[a]);
    const hayUsd = transacciones.some(t => t.importeUsd != null);
    const base = hayUsd ? 'USD' : (monedas[0] || 'EUR');
    const tasas = { [base]: 1 };
    const ord = ordenar(transacciones);
    const usadas = [];
    for (const m of monedas) {
      if (m === base) continue;
      let t = null;
      if (base === 'USD') for (let i = ord.length - 1; i >= 0; i--) {
        const x = ord[i];
        if (x.moneda === m && x.importeUsd > 0 && x.importeBruto > 0) { t = x; break; }
      }
      if (t) { tasas[m] = t.importeUsd / t.importeBruto; usadas.push(`${m} ${tasas[m].toFixed(4)}`); }
      else { tasas[m] = 1; avisos.push(`Sin tipo de cambio de ${m} a ${base}: se trata 1:1.`); }
    }
    if (usadas.length) avisos.unshift(`Importes en ${base}. Cambio aplicado (último implícito en tus operaciones): ${usadas.join(', ')}.`);
    return { base, tasas, avisos };
  }

  /**
   * Devuelve { posiciones, resumen, avisos }. Todos los importes salen en la moneda base (resumen.moneda).
   * posiciones: todas las que han existido (cantidad 0 = cerradas).
   */
  function calcularPosiciones(transacciones, precios) {
    precios = precios || {};
    const avisos = [];
    const { base, tasas, avisos: avTasas } = calcularTasas(transacciones);
    avisos.push(...avTasas);
    const mapa = new Map();
    for (const t of ordenar(transacciones)) {
      if (!mapa.has(t.isin)) mapa.set(t.isin, nuevaPos(t));
      const pos = mapa.get(t.isin);
      pos.activo = t.activo || pos.activo;
      aplicar(pos, t, avisos);
    }
    const sinCambio = new Map(); // "USD→EUR" -> nº de posiciones abiertas afectadas
    const posiciones = [...mapa.values()].map(p => {
      const k = tasas[p.moneda] ?? 1;
      const abierta = p.cantidad > 0;
      const pr = precios[p.isin] || precios[p.isin.split(':').pop()];
      // El precio puede cotizar en otra divisa que la posición (acción de NASDAQ comprada en EUR)
      const fx = pr ? cambio(precios, pr.divisa, p.moneda) : null;
      if (pr && fx == null && abierta) {
        const par = `${dolar(pr.divisa)}→${dolar(p.moneda)}`;
        sinCambio.set(par, (sinCambio.get(par) || 0) + 1);
      }
      const precioActual = pr && fx != null ? pr.precio * fx * k : null;
      const coste = p.costeTotal * k;
      const valor = abierta && precioActual != null ? p.cantidad * precioActual : null;
      const rent = valor != null ? valor - coste : null;
      if (abierta && !pr) avisos.push(`Sin precio actual para ${p.activo} (${p.isin}).`);
      return {
        ...p, abierta, costeTotal: coste, realizado: p.realizado * k, monedaOrigen: p.moneda, moneda: base,
        costeMedio: abierta ? coste / p.cantidad : 0,
        precioActual, valor, rentabilidad: rent,
        rentabilidadPct: rent != null && coste > 0 ? rent / coste : null,
        pesoPct: null,
      };
    });
    sinCambio.forEach((n, par) => {
      const [de, a] = par.split('→');
      avisos.push(`Falta el cambio ${par} para valorar ${n} posiciones: añade en Precios una fila con ticker CURRENCY:${de}${a} y precio =GOOGLEFINANCE("CURRENCY:${de}${a}").`);
    });
    const conPrecio = posiciones.filter(p => p.valor != null);
    const valorTotal = conPrecio.reduce((s, p) => s + p.valor, 0);
    const costeConPrecio = conPrecio.reduce((s, p) => s + p.costeTotal, 0);
    conPrecio.forEach(p => { p.pesoPct = valorTotal > 0 ? p.valor / valorTotal : 0; });
    const rentabilidad = valorTotal - costeConPrecio;
    return {
      posiciones, avisos,
      resumen: {
        valorTotal,
        capitalInvertido: posiciones.reduce((s, p) => s + p.costeTotal, 0),
        rentabilidad,
        rentabilidadPct: costeConPrecio > 0 ? rentabilidad / costeConPrecio : null,
        realizado: posiciones.reduce((s, p) => s + p.realizado, 0),
        moneda: base, tasas,
      },
    };
  }

  /** Capital invertido (coste de lo que se tiene) al cierre de cada fecha con movimientos, en moneda base. */
  function serieCapital(transacciones, tasas) {
    tasas = tasas || calcularTasas(transacciones).tasas;
    const mapa = new Map();
    const puntos = [];
    for (const t of ordenar(transacciones)) {
      if (!mapa.has(t.isin)) mapa.set(t.isin, nuevaPos(t));
      aplicar(mapa.get(t.isin), t, []);
      let capital = 0;
      mapa.forEach(p => { capital += p.costeTotal * (tasas[p.moneda] ?? 1); });
      if (puntos.length && puntos[puntos.length - 1].fecha === t.fecha) puntos[puntos.length - 1].capital = capital;
      else puntos.push({ fecha: t.fecha, capital });
    }
    return puntos;
  }

  const API = { num, fecha, tipo, divisaDeTicker, esInstantanea, posicionesDeInstantanea, normalizarFilas, normalizarPrecios, calcularPosiciones, serieCapital };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.Calculos = API;
})(typeof window !== 'undefined' ? window : globalThis);
