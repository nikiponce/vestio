/* Portfolio calculations (weighted average cost). Works in the browser and in Node (tests).

   Input formats (detected from the header row, not from column position):
   - Common:    fecha_utc, instrumento, isin, divisa, operacion, cantidad, precio, importe_divisa, comision
   - Quantfury: fecha_utc, id_posicion, estado_posicion, instrumento, divisa, operacion, cantidad, precio,
                importe_divisa, importe_usd, pnl_realizado_divisa, pnl_realizado_usd
   - Trade Republic (export): datetime, date, account_type, category, type, asset_class, name, symbol, shares,
                price, amount, fee, tax, currency, ..., transaction_id (see adaptTradeRepublic)
   - DEGIRO (transactions export): Fecha, Hora, Producto, ISIN, Bolsa de referencia, Centro de ejecución, Número,
                Precio, (currency), Valor local, (currency), Valor EUR, ..., Costes de transacción y/o externos EUR,
                Total EUR, ID Orden (see adaptDegiro)
   - Legacy:    Fecha, Tipo, Activo, ISIN, Cantidad, Precio, Importe, Comisión, Moneda (also without header)
   The key of each position is isin || instrument (stored in t.isin).

   The header names above are the sheet's format (Spanish, user data) and must not be translated. Internal
   names are English; user-facing messages are Spanish. */
(function (root) {
  'use strict';

  const EPS = 1e-9;
  const TOL = 0.03; // tolerance when checking quantity × price ≈ amount

  /** Defensive number parsing: 1234.5, "1.234,56", "1,234.56", "12,5 €". */
  function parseNumber(v) {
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

  function isValidDate(y, m, d) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  /** Returns 'YYYY-MM-DD' or null. Accepts ISO (optional time), dd/mm/yyyy and Sheets serial numbers. */
  function parseDate(v) {
    if (typeof v === 'number' && isFinite(v)) {
      return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000).toISOString().slice(0, 10);
    }
    const s = String(v == null ? '' : v).trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m && isValidDate(+m[1], +m[2], +m[3])) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
    if (m && isValidDate(+m[3], +m[2], +m[1])) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return null;
  }

  /** 'HH:MM' if the date carries a time, otherwise '00:00'. */
  function parseTime(v) {
    const m = String(v == null ? '' : v).match(/[ T](\d{1,2}):(\d{2})/);
    return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '00:00';
  }

  /** Accepts "Compra", "Venta", "Compra (apertura)", "Venta (cierre)", "Venta (reducción)", buy/sell. Returns 'buy' | 'sell' | null. */
  function parseType(v) {
    const s = String(v == null ? '' : v).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (/^(compra|buy)\b/.test(s)) return 'buy';
    if (/^(venta|sell)\b/.test(s)) return 'sell';
    return null;
  }

  // ---------- Headers ----------

  function cleanHeader(h) {
    return String(h == null ? '' : h).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  // internal field -> accepted sheet header names (already cleaned)
  const TX_ALIASES = {
    date: ['fecha', 'fecha_utc'], type: ['tipo', 'operacion'], asset: ['activo', 'nombre', 'producto'],
    instrument: ['instrumento', 'ticker', 'ticker_google_finance'], isin: ['isin'], quantity: ['cantidad'], price: ['precio'],
    amount: ['importe', 'importe_divisa', 'importe_operacion'], fee: ['comision', 'comisiones'], currency: ['moneda', 'divisa'],
    usdAmount: ['importe_usd'], pnl: ['pnl_realizado_divisa'], pnlUsd: ['pnl_realizado_usd'],
    dividend: ['dividendo_divisa'], dividendUsd: ['dividendo_usd'], status: ['estado_posicion'],
  };
  const PRICE_ALIASES = {
    isin: ['isin'], instrument: ['instrumento', 'nombre', 'name'], ticker: ['ticker'],
    priceGf: ['precio_gf', 'precio_googlefinance', 'precio_google_finance', 'precio_google'],
    price: ['precio_actual', 'precio'], date: ['fecha_precio', 'fecha'], currency: ['divisa', 'moneda'],
  };
  // Currency each GOOGLEFINANCE exchange quotes in (for prices without a currency column)
  const EXCHANGE_CURRENCY = {
    NASDAQ: 'USD', NYSE: 'USD', NYSEARCA: 'USD', NYSEAMERICAN: 'USD', BATS: 'USD', OTCMKTS: 'USD',
    EPA: 'EUR', BIT: 'EUR', BME: 'EUR', ETR: 'EUR', FRA: 'EUR', AMS: 'EUR', EBR: 'EUR', ELI: 'EUR', HEL: 'EUR', VIE: 'EUR',
    SWX: 'CHF', TSE: 'CAD', TYO: 'JPY', HKG: 'HKD', STO: 'SEK', CPH: 'DKK',
  };

  /** "NASDAQ:NOVA" -> USD, "EPA:DELTA" -> EUR, "CURRENCY:BTCUSD" -> USD. null if it cannot be deduced. */
  function currencyFromTicker(ticker) {
    const m = String(ticker || '').trim().toUpperCase().match(/^([A-Z]+):(.+)$/);
    if (!m) return null;
    if (m[1] === 'CURRENCY') return /^[A-Z]{4,}$/.test(m[2]) ? m[2].slice(-3) : null;
    return EXCHANGE_CURRENCY[m[1]] || null;
  }

  const toUsd = (c) => (c === 'USDT' || c === 'USDC' ? 'USD' : c);

  // Google Finance exchange codes that TradingView names differently
  const TV_EXCHANGE = { EPA: 'EURONEXT', AMS: 'EURONEXT', EBR: 'EURONEXT', ELI: 'EURONEXT', ETR: 'XETR', FRA: 'FWB', BIT: 'MIL', LON: 'LSE', SWX: 'SIX', TYO: 'TSE', HKG: 'HKEX', TSE: 'TSX', NYSEARCA: 'AMEX', NYSEAMERICAN: 'AMEX' };

  /** TradingView chart URL from the Prices ticker or, without one, the instrument key. null if it is only an ISIN or a name. */
  function tradingViewUrl(ticker, key) {
    const s = String(ticker || key || '').trim().toUpperCase();
    if (!/^([A-Z]+:)?[A-Z0-9._!-]+$/.test(s) || /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(s) || s.startsWith('EFECTIVO-')) return null;
    const [exchange, code] = s.includes(':') ? s.split(':') : ['', s];
    const symbol = !exchange || exchange === 'CURRENCY' ? code : `${TV_EXCHANGE[exchange] || exchange}:${code}`;
    return `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(symbol)}`;
  }

  /** Rate to convert a price from `from` to `to`, taken from Prices (ticker CURRENCY:USDEUR or its inverse). null if missing. */
  function exchangeRate(prices, from, to) {
    from = toUsd(from); to = toUsd(to);
    if (!from || !to || from === to) return 1;
    const direct = prices[from + to];
    if (direct && direct.price > 0) return direct.price;
    const inverse = prices[to + from];
    if (inverse && inverse.price > 0) return 1 / inverse.price;
    return null;
  }

  // Column order of the legacy format, for sheets without a header
  const LEGACY_TX = { date: 0, type: 1, asset: 2, isin: 3, quantity: 4, price: 5, amount: 6, fee: 7, currency: 8 };
  const LEGACY_PRICES = { isin: 0, ticker: 1, price: 2, date: 3 };

  function headerMap(row, aliases) {
    if (!row) return null;
    const hs = row.map(cleanHeader);
    const idx = {};
    let n = 0;
    for (const [field, names] of Object.entries(aliases)) {
      const i = hs.findIndex(h => names.includes(h));
      if (i > -1) { idx[field] = i; n++; }
    }
    return n >= 3 ? idx : null;
  }

  // ---------- Repairing numbers mangled by the sheet's locale ----------

  function matches(q, p, ref) {
    return q > 0 && p > 0 && ref > 0 && Math.abs(q * p - ref) / ref <= TOL;
  }

  /** Integer whose digits are the quantity with its decimal separator lost: text "1.040.763" or number 1040763 (Sheets in es-ES). */
  function lostDecimalDigits(raw) {
    if (typeof raw === 'number') return Number.isInteger(raw) && raw >= 1000 ? raw : null;
    const s = String(raw == null ? '' : raw).trim();
    return /^\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, '')) : null;
  }

  function quantityCandidates(raw) {
    const out = [];
    const n = parseNumber(raw);
    if (!isNaN(n)) out.push(Math.abs(n));
    const d = lostDecimalDigits(raw);
    if (d != null) for (let k = 0; k <= 9; k++) out.push(d / 10 ** k);
    return out;
  }

  /** Finds the quantity/price reading whose product matches `ref`. Returns null if none does. */
  function repair(qRaw, pRaw, ref, decimals) {
    if (!(ref > 0)) return null;
    const p0 = parseNumber(pRaw);
    const qs = quantityCandidates(qRaw);
    const d = lostDecimalDigits(qRaw);
    // quantity × price is invariant when zeros move from one to the other, so the usual reading (quantity with
    // `decimals` decimals) is tried first and any other scale only afterwards.
    const usual = d != null ? [d / 10 ** decimals] : qs;
    if (!isNaN(p0)) {
      for (const list of [usual, qs]) {
        for (let j = 0; j <= 4; j++) { // price as is first, then divided by 10, 100…
          const p = p0 / 10 ** j;
          let best = null;
          for (const q of list) {
            if (!matches(q, p, ref)) continue;
            const err = Math.abs(q * p - ref);
            if (!best || err < best.err) best = { q, p, err };
          }
          if (best) return { q: best.q, p: best.p };
        }
      }
    }
    // Unrecoverable price (e.g. Sheets turned it into a date): trust the quantity and deduce the price,
    // assuming `decimals` decimals (6 for stocks, 8 for crypto).
    if (d != null) {
      const q = d / 10 ** decimals;
      if (q > 0) return { q, p: ref / q };
    }
    return null;
  }

  // ---------- Trade Republic export adapter ----------
  // Raw export of the app: one row per movement (trades, dividends, deposits, interest, card payments…).
  // `shares` and `price` come mangled when pasted into a Sheets tab in es-ES: the decimal point is read as a
  // thousands separator (shares have 10 decimals, price 6), e.g. 0.299832 -> 2998320000 and 166.76 -> 166760000.

  const TR_REQUIRED = ['transaction_id', 'asset_class', 'category', 'shares', 'symbol'];

  function isTradeRepublic(row) {
    if (!row) return false;
    const hs = row.map(cleanHeader);
    return TR_REQUIRED.every(h => hs.includes(h));
  }

  /**
   * Finds shares × price ≈ amount reading the raw values as they are first, then as mangled by the locale.
   * `quantity` is the exact number of shares when the row's description states it ("…, quantity: 0.043894").
   */
  function trQuantityPrice(qRaw, pRaw, amount, quantity) {
    // each raw value read normally and, if it looks like digits with lost decimals ("2.998.320.000"), as a plain integer
    const readings = (raw) => [Math.abs(parseNumber(raw)), lostDecimalDigits(raw)].filter(v => v != null && !isNaN(v));
    const prices = readings(pRaw);
    if (quantity > 0) {
      for (let b = 0; b <= 12; b++) for (const p0 of prices) {
        if (matches(quantity, p0 / 10 ** b, amount)) return { q: quantity, p: p0 / 10 ** b };
      }
      return { q: quantity, p: amount / quantity };
    }
    // the export writes shares with 10 decimals and the price with 6 (older rows) or 10 (newer ones)
    const scales = [[0, 0], [10, 6], [10, 10]];
    for (let a = 0; a <= 10; a++) for (let b = 0; b <= 12; b++) scales.push([a, b]);
    let best = null;
    for (const [a, b] of scales) {
      for (const q0 of readings(qRaw)) for (const p0 of prices) {
        const q = q0 / 10 ** a, p = p0 / 10 ** b;
        if (!matches(q, p, amount)) continue;
        const err = Math.abs(q * p - amount);
        if (!best || err < best.err - 1e-9) best = { q, p, err };
      }
      if (best && best.err < 0.02) break; // matches to the cent: first scale in preference order wins
    }
    return best;
  }

  /** Cash amounts are written with 6 decimals and get mangled too: 0.03 -> 30000, 10.48 -> 10480000. */
  function trCashAmount(raw) {
    const n = Math.abs(parseNumber(raw));
    const d = lostDecimalDigits(raw);
    const v = d != null ? d : n;
    return Number.isInteger(v) && v >= 10000 && v % 10000 === 0 ? v / 1e6 : n;
  }

  /** Trade Republic export rows -> { transactions, dividends, errors, warnings } (same shape as normalizeRows). */
  function adaptTradeRepublic(rows) {
    const hs = rows[0].map(cleanHeader);
    const col = (name) => hs.indexOf(name);
    const C = { date: col('date'), datetime: col('datetime'), type: col('type'),
      name: col('name'), symbol: col('symbol'), shares: col('shares'), price: col('price'), amount: col('amount'),
      fee: col('fee'), tax: col('tax'), currency: col('currency'), description: col('description') };
    const get = (r, k) => (C[k] > -1 ? r[C[k]] : undefined);
    const str = (v) => String(v == null ? '' : v).trim();
    const transactions = [], dividends = [], errors = [], warnings = [];
    const savebacks = [], perks = [];
    const skipped = {};
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (isEmptyRow(r)) continue;
      const n = i + 1;
      const type = str(get(r, 'type')).toUpperCase();
      if (/MIGRATION/.test(type)) continue; // account migrations: ignored on purpose, not worth a warning
      if (type === 'BENEFITS_SAVEBACK' || type === 'STOCKPERK') { // cash reward (gross, with tax withheld); the shares come in a later BUY row
        const sDate = parseDate(get(r, 'date')) || parseDate(get(r, 'datetime'));
        const sIsin = str(get(r, 'symbol')).toUpperCase();
        if (!sDate || !sIsin) { errors.push({ row: i + 1, reason: 'saveback sin fecha o ISIN' }); continue; }
        const gross = trCashAmount(get(r, 'amount')), tax = trCashAmount(get(r, 'tax'));
        const reward = { row: i + 1, date: sDate, asset: str(get(r, 'name')) || sIsin, isin: sIsin,
          currency: str(get(r, 'currency')).toUpperCase() || 'EUR', gross, tax: isNaN(tax) ? 0 : tax, net: gross - (isNaN(tax) ? 0 : tax), buy: null };
        (type === 'STOCKPERK' ? perks : savebacks).push(reward);
        continue;
      }
      // everything else is a cash movement. A Stockperk or Saveback is cash too: the shares it pays for come in their own BUY row
      if (!['BUY', 'SELL', 'DIVIDEND'].includes(type)) { skipped[type || '?'] = (skipped[type || '?'] || 0) + 1; continue; }
      const date = parseDate(get(r, 'date')) || parseDate(get(r, 'datetime'));
      const isin = str(get(r, 'symbol')).toUpperCase();
      const asset = str(get(r, 'name')) || isin;
      const currency = str(get(r, 'currency')).toUpperCase() || 'EUR';
      const amount = Math.abs(parseNumber(get(r, 'amount')));
      if (!date) { errors.push({ row: n, reason: 'fecha no válida' }); continue; }
      if (!isin) { errors.push({ row: n, reason: 'falta el ISIN (symbol)' }); continue; }
      if (isNaN(amount)) { errors.push({ row: n, reason: 'importe no válido' }); continue; }
      if (type === 'DIVIDEND') {
        dividends.push({ row: n, date, asset, isin, currency, amount: trCashAmount(get(r, 'amount')), usdAmount: null });
        continue;
      }
      const stated = str(get(r, 'description')).match(/quantity:\s*([\d.]+)/i);
      const qp = trQuantityPrice(get(r, 'shares'), get(r, 'price'), amount, stated ? Number(stated[1]) : NaN);
      if (!qp) { errors.push({ row: n, reason: `cantidad × precio no cuadra con el importe (${isin})` }); continue; }
      const fee = Math.abs(parseNumber(get(r, 'fee')));
      transactions.push({
        row: n, date, time: parseTime(get(r, 'datetime')), type: type === 'BUY' ? 'buy' : 'sell', asset, isin,
        quantity: qp.q, price: qp.p, amount, fee: isNaN(fee) ? 0 : fee, currency,
        grossAmount: amount, usdAmount: null, pnlUsd: null,
      });
    }
    matchSavebacks([...savebacks, ...perks], transactions);
    savebacks.forEach(sb => { if (sb.buy) sb.buy.free = true; }); // not capital invested by the user
    // A Stockperk is a gift (referral reward): its shares are not a purchase. They count in the position but cost nothing,
    // so they do not raise the invested capital and the whole proceeds are gain when sold.
    for (const pk of perks) {
      if (pk.buy) { pk.buy.gift = true; pk.buy.fee = 0; } else warnings.push(`Trade Republic: no se encuentra la compra del Stockperk de ${pk.asset} (${pk.date}); sus acciones no cuentan.`);
    }
    const skippedTotal = Object.values(skipped).reduce((s, v) => s + v, 0);
    if (skippedTotal) warnings.push(`Trade Republic: ${skippedTotal} movimientos que no son operaciones ni dividendos no se usan (${Object.entries(skipped).map(([t, c]) => `${t} ×${c}`).join(', ')}).`);
    return { transactions, dividends, errors, warnings, savebacks };
  }

  /** Pairs each saveback with the first later BUY of the same ISIN whose amount equals the reward net of tax. */
  function matchSavebacks(savebacks, transactions) {
    const used = new Set();
    for (const sb of [...savebacks].sort((a, b) => a.date.localeCompare(b.date))) {
      const buy = transactions.find(t => t.type === 'buy' && t.isin === sb.isin && t.date >= sb.date && !used.has(t) && Math.abs(t.amount - sb.net) < 0.015);
      if (buy) { used.add(buy); sb.buy = buy; }
    }
  }

  /** Totals of the savebacks; value/gain only for those whose purchase was found and whose position has a price. */
  function savebackSummary(savebacks, positions) {
    const byIsin = new Map((positions || []).map(p => [p.isin, p]));
    let gross = 0, tax = 0, net = 0, value = 0, valued = 0, unmatched = 0;
    for (const sb of savebacks || []) {
      gross += sb.gross; tax += sb.tax; net += sb.net;
      if (!sb.buy) { unmatched++; continue; }
      const pos = byIsin.get(sb.isin);
      if (!pos || pos.currentPrice == null) { unmatched++; continue; }
      value += sb.buy.quantity * pos.currentPrice; valued += sb.net;
    }
    const gain = value - valued;
    return { count: (savebacks || []).length, gross, tax, net, value, gain, gainPct: valued > 0 ? gain / valued : null, unmatched };
  }

  // ---------- DEGIRO transactions export adapter ----------
  // One row per order: Número is negative for a sale; costs come as negative numbers. Everything is read in EUR
  // (Valor EUR), so the price is deduced as amount / quantity and a foreign currency or GBX quote does not matter.

  const DG_REQUIRED = ['producto', 'isin', 'numero', 'valor_eur', 'id_orden'];

  function isDegiro(row) {
    if (!row) return false;
    const hs = row.map(cleanHeader);
    return DG_REQUIRED.every(h => hs.includes(h));
  }

  /** DEGIRO transactions rows -> { transactions, dividends, errors, warnings } (same shape as normalizeRows). */
  function adaptDegiro(rows) {
    const hs = rows[0].map(cleanHeader);
    const col = (name) => hs.indexOf(name);
    const C = { date: col('fecha'), time: col('hora'), asset: col('producto'), isin: col('isin'), quantity: col('numero'),
      eur: col('valor_eur'), total: col('total_eur'), fxFee: col('comision_autofx'), fee: col('costes_de_transaccion_y_o_externos_eur') };
    const str = (v) => String(v == null ? '' : v).trim();
    const transactions = [], errors = [], warnings = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (isEmptyRow(r)) continue;
      const n = i + 1;
      const date = parseDate(r[C.date]);
      const isin = str(r[C.isin]).toUpperCase();
      const asset = str(r[C.asset]) || isin;
      // Número uses "," for thousands ("4,573" shares) and "." for decimals: parseNumber would read the former as 4.573
      const qRaw = r[C.quantity];
      const signed = typeof qRaw === 'string' && /^\s*-?\d{1,3}(,\d{3})+(\.\d+)?\s*$/.test(qRaw) ? Number(qRaw.replace(/,/g, '')) : parseNumber(qRaw);
      let amount = Math.abs(parseNumber(C.eur > -1 ? r[C.eur] : NaN));
      const fee = (v) => { const x = Math.abs(parseNumber(v)); return isNaN(x) ? 0 : x; };
      const costs = fee(C.fee > -1 ? r[C.fee] : null) + fee(C.fxFee > -1 ? r[C.fxFee] : null);
      if (!date) { errors.push({ row: n, reason: 'fecha no válida' }); continue; }
      if (!isin) { errors.push({ row: n, reason: 'falta el ISIN' }); continue; }
      if (isNaN(signed) || signed === 0) { errors.push({ row: n, reason: `número de acciones no válido (${isin})` }); continue; }
      if (isNaN(amount) && C.total > -1) { // fall back to Total EUR, which already includes the costs
        const total = Math.abs(parseNumber(r[C.total]));
        if (!isNaN(total)) amount = signed < 0 ? total + costs : total - costs;
      }
      if (isNaN(amount)) { errors.push({ row: n, reason: `importe en EUR no válido (${isin})` }); continue; }
      const quantity = Math.abs(signed);
      transactions.push({
        row: n, date, time: parseTime(`${date} ${str(r[C.time])}`), type: signed < 0 ? 'sell' : 'buy', asset, isin,
        quantity, price: amount / quantity, amount, fee: costs, currency: 'EUR',
        grossAmount: amount, usdAmount: null, pnlUsd: null,
      });
    }
    return { transactions, dividends: [], errors, warnings, savebacks: [] };
  }

  // ---------- Row normalisation ----------

  const isEmptyRow = (r) => !r || r.every(c => c === '' || c == null);

  /**
   * Turns raw rows into valid transactions. If the first row is a known header it locates the columns;
   * otherwise the legacy column order is assumed and the first row is row 2.
   * Returns { transactions, errors, warnings }. Invalid rows do not break the rest.
   */
  function normalizeRows(rows, firstRow = 2) {
    if (isTradeRepublic((rows || [])[0])) return adaptTradeRepublic(rows);
    if (isDegiro((rows || [])[0])) return adaptDegiro(rows);
    const transactions = [];
    const dividends = [];
    const errors = [];
    const warnings = [];
    rows = rows || [];
    const header = headerMap(rows[0], TX_ALIASES);
    const idx = header || LEGACY_TX;
    const start = header ? 1 : 0;
    const base = header ? 1 : firstRow; // sheet row number = index + base
    const g = (r, field) => (idx[field] != null ? r[idx[field]] : undefined);
    let repaired = 0;

    for (let i = start; i < rows.length; i++) {
      const r = rows[i];
      const n = i + base;
      if (isEmptyRow(r)) continue;
      const date = parseDate(g(r, 'date'));
      const type = parseType(g(r, 'type'));
      const instrument = String(g(r, 'instrument') == null ? '' : g(r, 'instrument')).trim();
      const isinCol = String(g(r, 'isin') == null ? '' : g(r, 'isin')).trim();
      const key = (isinCol || instrument).toUpperCase();
      const asset = String(g(r, 'asset') || instrument || isinCol).trim();
      const currency = String(g(r, 'currency') || 'EUR').trim().toUpperCase() || 'EUR';
      const pnl = parseNumber(g(r, 'pnl'));
      const usdAmount = parseNumber(g(r, 'usdAmount'));
      const pnlUsd = parseNumber(g(r, 'pnlUsd'));
      let q = Math.abs(parseNumber(g(r, 'quantity')));
      let price = parseNumber(g(r, 'price'));
      const grossAmount = Math.abs(parseNumber(g(r, 'amount')));
      const fee = parseNumber(g(r, 'fee'));
      const status = cleanHeader(g(r, 'status'));
      if (/^dividendo/.test(cleanHeader(g(r, 'type')))) { // Quantfury: its own row with operacion = Dividendo
        let div = parseNumber(g(r, 'dividend'));
        const divUsd = parseNumber(g(r, 'dividendUsd'));
        if (isNaN(div) && isNaN(divUsd)) div = q * price; // no dividend columns: quantity × dividend per share
        if (!date || !key) errors.push({ row: n, reason: !date ? 'fecha no válida' : 'falta el ISIN o el instrumento' });
        else if (isNaN(div) && isNaN(divUsd)) errors.push({ row: n, reason: 'dividendo sin importe' });
        else dividends.push({ row: n, date, asset, isin: key, currency, amount: isNaN(div) ? null : div, usdAmount: isNaN(divUsd) ? null : divUsd });
        continue;
      }
      let reason = null;
      if (!date) reason = 'fecha no válida';
      else if (!type) reason = `operación "${String(g(r, 'type') == null ? '' : g(r, 'type')).trim()}" no reconocida (debe ser Compra, Venta o Dividendo)`;
      else if (!key) reason = 'falta el ISIN o el instrumento';
      else if (isNaN(grossAmount) && isNaN(price)) reason = 'faltan precio e importe';
      else if (isNaN(q) && isNaN(grossAmount)) reason = 'cantidad no válida';
      if (reason) { errors.push({ row: n, reason }); continue; }

      // In Quantfury the amount of a sale is the cost of what was sold; what was collected is amount + pnl.
      const isSaleWithPnl = type === 'sell' && !isNaN(pnl) && !isNaN(grossAmount);
      const ref = isSaleWithPnl ? grossAmount + pnl : grossAmount;

      if (!isNaN(ref) && !matches(q, price, ref)) {
        const rep = repair(g(r, 'quantity'), g(r, 'price'), ref, instrument.includes('/') ? 8 : 6);
        if (rep) { q = rep.q; price = rep.p; repaired++; }
        else if (!isNaN(q) && !isNaN(price)) warnings.push(`Fila ${n}: cantidad × precio no cuadra con el importe (${key}). Se usa el importe.`);
      }
      const emptyQuantity = String(g(r, 'quantity') == null ? '' : g(r, 'quantity')).trim() === '';
      if (emptyQuantity && !isNaN(ref) && price > 0) q = ref / price;
      if (!(q > 0)) { errors.push({ row: n, reason: 'cantidad no válida' }); continue; }

      const amount = !isNaN(ref) ? ref : q * price;
      transactions.push({
        row: n, date, time: parseTime(g(r, 'date')), type, asset, isin: key, quantity: q,
        price: price > 0 ? price : amount / q, amount, fee: isNaN(fee) ? 0 : Math.abs(fee), currency,
        grossAmount: isNaN(grossAmount) ? null : grossAmount, usdAmount: isNaN(usdAmount) ? null : Math.abs(usdAmount),
        pnlUsd: type === 'sell' && !isNaN(pnlUsd) ? pnlUsd : null,
        posOpen: status ? status.startsWith('abierta') : null, // Quantfury: is the position still open (null = no such column)
      });
    }
    if (repaired) warnings.unshift(`${repaired} filas tenían cantidad/precio dañados por el formato numérico de la hoja; se han reconstruido a partir del importe.`);
    return { transactions, dividends, errors, warnings };
  }

  /** Prices rows -> { key: {ticker, price, currency, date} }. Indexed by ISIN and/or instrument. */
  function normalizePrices(rows) {
    const prices = {};
    const errors = [];
    rows = rows || [];
    const header = headerMap(rows[0], PRICE_ALIASES);
    let idx = header || LEGACY_PRICES;
    const start = header ? 1 : 0;
    const base = header ? 1 : 2;
    const g = (r, field) => (idx[field] != null ? r[idx[field]] : undefined);
    for (let i = start; i < rows.length; i++) {
      const r = rows[i];
      if (isEmptyRow(r)) continue;
      // the tab can hold several tables: a row that is itself a header (e.g. row 233) sets the columns of the rows below it
      const own = headerMap(r, PRICE_ALIASES);
      if (own) { idx = own; continue; }
      // Indexed by isin, instrument/name, ticker and ticker without exchange ("NASDAQ:GAMA" -> "GAMA")
      const ticker = String(g(r, 'ticker') == null ? '' : g(r, 'ticker')).trim();
      const keys = [...new Set([g(r, 'isin'), g(r, 'instrument'), ticker, ticker.split(':').pop()]
        .map(v => String(v == null ? '' : v).trim().toUpperCase()).filter(Boolean))];
      if (!keys.length) continue;
      // GOOGLEFINANCE price first; if the cell is empty or an error (#N/A) the one filled by the Apps Script
      const gf = parseNumber(g(r, 'priceGf'));
      const p = gf > 0 ? gf : parseNumber(g(r, 'price'));
      const blank = (v) => v == null || String(v).trim() === '';
      if (isNaN(p) && blank(g(r, 'price')) && blank(g(r, 'priceGf'))) continue; // listed but not priced yet (no ticker): the position just shows no value
      if (!(p >= 0)) { errors.push({ row: i + base, reason: `precio no válido para ${keys[0]} (${g(r, 'price') ?? 'vacío'})` }); continue; }
      const currency = String(g(r, 'currency') || '').trim().toUpperCase() || currencyFromTicker(ticker);
      const entry = { ticker, price: p, currency, date: g(r, 'date') ? parseDate(g(r, 'date')) : null };
      keys.forEach(k => { prices[k] = entry; });
    }
    return { prices, errors };
  }

  // ---------- Positions snapshot (DEGIRO "Portfolio") ----------
  // Headers: Producto, Symbol/ISIN, Cantidad, Precio de, Valor local (currency), (local amount), Valor en EUR.
  // It is not a history: no dates, purchases or cost, so return cannot be computed.

  function snapshotHeader(row) {
    if (!row) return null;
    const hs = row.map(cleanHeader);
    const idx = { product: hs.indexOf('producto'), isin: hs.indexOf('symbol_isin'), quantity: hs.indexOf('cantidad'),
      currency: hs.indexOf('valor_local'), eurValue: hs.indexOf('valor_en_eur') };
    return idx.product > -1 && idx.isin > -1 && idx.eurValue > -1 ? idx : null;
  }

  function isSnapshot(rows) {
    return !!snapshotHeader((rows || [])[0]);
  }

  /** Returns { positions, summary, warnings, errors } shaped like calculatePositions, without cost data. */
  function positionsFromSnapshot(rows) {
    const idx = snapshotHeader(rows[0]);
    const errors = [];
    const positions = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (isEmptyRow(r)) continue;
      const asset = String(r[idx.product] == null ? '' : r[idx.product]).trim();
      const isin = String(r[idx.isin] == null ? '' : r[idx.isin]).trim().toUpperCase();
      const currency = idx.currency > -1 ? String(r[idx.currency] || '').trim().toUpperCase() : '';
      const value = parseNumber(r[idx.eurValue]);
      const quantity = idx.quantity > -1 ? parseNumber(r[idx.quantity]) : NaN;
      if (!asset || isNaN(value)) { errors.push({ row: i + 1, reason: 'falta el producto o el valor en EUR' }); continue; }
      const isCash = !isin;
      if (isCash && Math.abs(value) < 0.005) continue; // zero cash balances
      positions.push({
        isin: isin || `EFECTIVO-${currency || i}`, asset: isCash ? `Efectivo (${currency || 'EUR'})` : asset,
        currency: 'EUR', originCurrency: currency || 'EUR', open: true,
        quantity: quantity > 0 ? quantity : null,
        currentPrice: quantity > 0 ? value / quantity : null, // already in EUR (avoids GBX, AUD… trouble)
        value, totalCost: null, avgCost: null, avgPrice: null, realized: null, gain: null, gainPct: null, weightPct: null,
      });
    }
    const totalValue = positions.reduce((s, p) => s + p.value, 0);
    positions.forEach(p => { p.weightPct = totalValue > 0 ? p.value / totalValue : 0; });
    return {
      positions, errors,
      warnings: ['Esta cartera es una instantánea de posiciones (exportación "Portfolio"): los valores son los del día de la exportación y no hay coste, rentabilidad ni evolución. Para tenerlos hace falta la exportación de transacciones del bróker.'],
      summary: { totalValue, investedCapital: null, gain: null, gainPct: null, realized: null, dividends: null, currency: 'EUR', rates: { EUR: 1 } },
    };
  }

  // ---------- Calculation ----------

  function sortTransactions(transactions) {
    return transactions.slice().sort((a, b) =>
      a.date !== b.date ? (a.date < b.date ? -1 : 1)
        : (a.time || '') !== (b.time || '') ? ((a.time || '') < (b.time || '') ? -1 : 1)
          : a.type !== b.type ? (a.type === 'buy' ? -1 : 1) : a.row - b.row);
  }

  /** Applies a transaction to a position's state (weighted average cost). */
  function applyTransaction(pos, t, warnings) {
    pos.fees += t.fee || 0; // every fee paid on the position, buys and sells, whether it is still open or not
    if (t.type === 'buy') {
      if (!t.gift) { // a gift (Stockperk) adds shares at no cost
        pos.totalCost += t.amount + t.fee;
        pos.baseCost += t.amount; // cost without fees, for the average purchase price
        if (t.free) pos.freeCost += t.amount + t.fee; // bought with a saveback: a real cost, but not capital put in by the user
      }
      pos.quantity += t.quantity;
    } else {
      let q = t.quantity;
      let factor = 1;
      if (q > pos.quantity * (1 + 1e-4) + 1e-5) {
        warnings.push(`Fila ${t.row}: venta de ${t.quantity} ${t.isin} supera la cantidad en cartera (${pos.quantity}). Se ajusta.`);
        q = pos.quantity;
        factor = t.quantity > 0 ? q / t.quantity : 0;
      } else if (q > pos.quantity) q = pos.quantity; // rounding difference
      else if (pos.quantity - q <= pos.quantity * 1e-4 + 1e-5) q = pos.quantity; // sells all but a rounding residue: close it
      const avg = pos.quantity > EPS ? pos.totalCost / pos.quantity : 0;
      const avgBase = pos.quantity > EPS ? pos.baseCost / pos.quantity : 0;
      const avgFree = pos.quantity > EPS ? pos.freeCost / pos.quantity : 0;
      const gain = (t.amount - t.fee) * factor - avg * q;
      pos.realized += gain;
      // Quantfury gives each sale's result in USD: kept apart so a USD portfolio can use it as is
      if (t.pnlUsd != null) pos.realizedUsd += t.pnlUsd * factor; else pos.realizedNoUsd += gain;
      // Quantfury files a partial sale of a position that is still open apart from the closed ones
      if (t.posOpen) {
        pos.partial += gain;
        if (t.pnlUsd != null) pos.partialUsd += t.pnlUsd * factor; else pos.partialNoUsd += gain;
      }
      pos.baseCost -= avgBase * q;
      pos.totalCost -= avg * q;
      pos.freeCost -= avgFree * q;
      pos.quantity -= q;
      if (pos.quantity < EPS) { pos.quantity = 0; pos.totalCost = 0; pos.baseCost = 0; pos.freeCost = 0; }
    }
  }

  function newPosition(t) {
    return { isin: t.isin, asset: t.asset, currency: t.currency, quantity: 0, totalCost: 0, baseCost: 0, freeCost: 0, fees: 0, realized: 0, realizedUsd: 0, realizedNoUsd: 0, partial: 0, partialUsd: 0, partialNoUsd: 0 };
  }

  /**
   * Base currency and exchange rates. With a usdAmount column (Quantfury) the base is USD and each currency's rate
   * is the one implied by its latest trade (usdAmount / grossAmount). Without it and with several currencies
   * conversion is impossible: a warning is added and 1:1 is used.
   */
  function calculateRates(transactions) {
    const warnings = [];
    const counts = {};
    transactions.forEach(t => { counts[t.currency] = (counts[t.currency] || 0) + 1; });
    const currencies = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const hasUsd = transactions.some(t => t.usdAmount != null);
    const base = hasUsd ? 'USD' : (currencies[0] || 'EUR');
    const rates = { [base]: 1 };
    const sorted = sortTransactions(transactions);
    const used = [];
    for (const c of currencies) {
      if (c === base) continue;
      let t = null;
      if (base === 'USD') for (let i = sorted.length - 1; i >= 0; i--) {
        const x = sorted[i];
        if (x.currency === c && x.usdAmount > 0 && x.grossAmount > 0) { t = x; break; }
      }
      if (t) { rates[c] = t.usdAmount / t.grossAmount; used.push(`${c} ${rates[c].toFixed(4)}`); }
      else { rates[c] = 1; warnings.push(`Sin tipo de cambio de ${c} a ${base}: se trata 1:1.`); }
    }
    if (used.length) warnings.unshift(`Importes en ${base}. Cambio aplicado (último implícito en tus operaciones): ${used.join(', ')}.`);
    return { base, rates, warnings };
  }

  /**
   * Returns { positions, summary, warnings }. All amounts are in the base currency (summary.currency).
   * positions: every position that has existed (quantity 0 = closed).
   */
  function calculatePositions(transactions, prices, dividends) {
    prices = prices || {};
    const warnings = [];
    const { base, rates, warnings: rateWarnings } = calculateRates(transactions);
    warnings.push(...rateWarnings);
    const map = new Map();
    for (const t of sortTransactions(transactions)) {
      if (!map.has(t.isin)) map.set(t.isin, newPosition(t));
      const pos = map.get(t.isin);
      pos.asset = t.asset || pos.asset;
      applyTransaction(pos, t, warnings);
    }
    // Dividends received: added to the position's realized result. In USD base, dividendo_usd is used.
    let totalDividends = 0;
    for (const d of dividends || []) {
      if (!map.has(d.isin)) map.set(d.isin, newPosition({ isin: d.isin, asset: d.asset, currency: d.currency }));
      const pos = map.get(d.isin);
      const v = base === 'USD' && d.usdAmount != null ? d.usdAmount : (d.amount ?? d.usdAmount) * (rates[d.currency] ?? 1);
      pos.dividends = (pos.dividends || 0) + v;
      totalDividends += v;
    }
    const missingRate = new Map(); // "USD→EUR" -> number of affected open positions
    const positions = [...map.values()].map(p => {
      const k = rates[p.currency] ?? 1;
      const divs = p.dividends || 0; // already in base currency
      // In USD base, the sheet's own pnl_realizado_usd is exact (daily rate); sales without it use the average rate
      const sales = base === 'USD' ? p.realizedUsd + p.realizedNoUsd * k : p.realized * k;
      const partial = base === 'USD' ? p.partialUsd + p.partialNoUsd * k : p.partial * k;
      const open = p.quantity > 0;
      const pr = prices[p.isin] || prices[p.isin.split(':').pop()];
      // The price may be quoted in another currency than the position (NASDAQ stock bought in EUR)
      const fx = pr ? exchangeRate(prices, pr.currency, p.currency) : null;
      if (pr && fx == null && open) {
        const pair = `${toUsd(pr.currency)}→${toUsd(p.currency)}`;
        missingRate.set(pair, (missingRate.get(pair) || 0) + 1);
      }
      const currentPrice = pr && fx != null ? pr.price * fx * k : null;
      const cost = p.totalCost * k;
      const capital = (p.totalCost - p.freeCost) * k; // cost minus what Stockperks and savebacks paid for
      const baseCost = p.baseCost * k;
      const fees = p.fees * k;
      const value = open && currentPrice != null ? p.quantity * currentPrice : null;
      const gain = value != null ? value - cost : null;
      if (open && !pr) warnings.push(`Sin precio actual para ${p.asset} (${p.isin}).`);
      return {
        ...p, open, totalCost: cost, realized: sales + divs, sales, partial, dividends: divs, originCurrency: p.currency, currency: base,
        capital, fees, avgCost: open ? cost / p.quantity : 0,
        avgPrice: open ? baseCost / p.quantity : 0, // average purchase price, fees excluded
        currentPrice, value, gain, ticker: pr ? pr.ticker : '',
        gainPct: gain != null && cost > 0 ? gain / cost : null,
        weightPct: null,
      };
    });
    missingRate.forEach((n, pair) => {
      const [from, to] = pair.split('→');
      warnings.push(`Falta el cambio ${pair} para valorar ${n} posiciones: añade en Precios una fila con ticker CURRENCY:${from}${to} y precio =GOOGLEFINANCE("CURRENCY:${from}${to}").`);
    });
    const priced = positions.filter(p => p.value != null);
    const totalValue = priced.reduce((s, p) => s + p.value, 0);
    const pricedCost = priced.reduce((s, p) => s + p.totalCost, 0);
    priced.forEach(p => { p.weightPct = totalValue > 0 ? p.value / totalValue : 0; });
    const gain = totalValue - pricedCost;
    return {
      positions, warnings,
      summary: {
        totalValue,
        investedCapital: positions.reduce((s, p) => s + p.capital, 0),
        gain,
        gainPct: pricedCost > 0 ? gain / pricedCost : null,
        realized: positions.reduce((s, p) => s + p.realized, 0),
        dividends: totalDividends,
        // gains from partial sales in positions Quantfury still has open; null when the portfolio has no estado_posicion
        partialOpen: transactions.some(t => t.posOpen != null) ? positions.reduce((s, p) => s + p.partial, 0) : null,
        currency: base, rates,
      },
    };
  }

  /** Invested capital (cost of what is held) at the close of each date with activity, in base currency. */
  function capitalSeries(transactions, rates) {
    rates = rates || calculateRates(transactions).rates;
    const map = new Map();
    const points = [];
    for (const t of sortTransactions(transactions)) {
      if (!map.has(t.isin)) map.set(t.isin, newPosition(t));
      applyTransaction(map.get(t.isin), t, []);
      let capital = 0;
      map.forEach(p => { capital += (p.totalCost - p.freeCost) * (rates[p.currency] ?? 1); });
      if (points.length && points[points.length - 1].date === t.date) points[points.length - 1].capital = capital;
      else points.push({ date: t.date, capital });
    }
    return points;
  }

  /**
   * Estimated portfolio value over time, in base currency. There are no historical prices, so each position is
   * valued at the price of its latest trade up to that date. If `currentValue` is given (only when every open
   * position has a current price) it is added as the final point, dated `today`.
   * Returns [{ date, value, capital }].
   */
  function valueSeries(transactions, rates, currentValue, today) {
    rates = rates || calculateRates(transactions).rates;
    const map = new Map();
    const lastPrice = new Map(); // isin -> price of the latest trade, in the position's currency
    const points = [];
    for (const t of sortTransactions(transactions)) {
      if (!map.has(t.isin)) map.set(t.isin, newPosition(t));
      applyTransaction(map.get(t.isin), t, []);
      lastPrice.set(t.isin, t.price);
      let value = 0, capital = 0;
      map.forEach(p => {
        const k = rates[p.currency] ?? 1;
        value += p.quantity * lastPrice.get(p.isin) * k;
        capital += p.totalCost * k;
      });
      const last = points[points.length - 1];
      if (last && last.date === t.date) { last.value = value; last.capital = capital; }
      else points.push({ date: t.date, value, capital });
    }
    if (points.length && currentValue != null && today) {
      const last = points[points.length - 1];
      if (last.date === today) last.value = currentValue;
      else if (today > last.date) points.push({ date: today, value: currentValue, capital: last.capital });
    }
    return points;
  }

  const API = {
    parseNumber, parseDate, parseType, currencyFromTicker, tradingViewUrl, isSnapshot, positionsFromSnapshot,
    normalizeRows, normalizePrices, calculatePositions, savebackSummary, capitalSeries, valueSeries,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.Calculations = API;
})(typeof window !== 'undefined' ? window : globalThis);
