/* Tables with sorting, filters and pagination. All text is inserted with textContent (data comes from a sheet). */
window.Tables = (function () {
  const state = {
    pos: { col: 'value', dir: -1 },
    tx: { col: 'date', dir: -1, page: 0, perPage: 25 },
  };
  let data = { positions: [], transactions: [], fmt: null };
  let showClosed = true;

  const na = (v, f) => (v == null ? 'n/d' : f(v));
  const POSITION_COLS = [
    { k: 'asset', t: 'Activo', left: true },
    { k: 'quantity', t: 'Cantidad', f: (v, f) => f.num(v) },
    { k: 'avgPrice', t: 'Precio medio compra', f: (v, f) => na(v, f.money) },
    { k: 'avgCost', t: 'Coste medio', f: (v, f) => f.money(v) },
    { k: 'totalCost', t: 'Invertido', f: (v, f) => f.money(v) },
    { k: 'fees', t: 'Comisiones', f: (v, f) => f.money(v) },
    { k: 'currentPrice', t: 'Precio actual', f: (v, f) => na(v, f.money) },
    { k: 'value', t: 'Valor', f: (v, f) => na(v, f.money) },
    { k: 'weightPct', t: '% cartera', f: (v, f) => (v == null ? 'n/d' : f.pct(v, false)) },
    { k: 'gain', t: 'Rentab. €', f: (v, f) => na(v, f.money), sign: true },
    { k: 'gainPct', t: 'Rentab. %', f: (v, f) => (v == null ? 'n/d' : f.pct(v)), sign: true },
    { k: 'sales', t: 'Resultado ventas', f: (v, f) => na(v, f.money), sign: true },
    { k: 'dividends', t: 'Dividendos', f: (v, f) => na(v, f.money), sign: true },
  ];
  const TYPE_LABEL = { buy: 'Compra', sell: 'Venta' };
  const TRANSACTION_COLS = [
    { k: 'date', t: 'Fecha', left: true },
    { k: 'type', t: 'Tipo', left: true, f: (v) => TYPE_LABEL[v] || v },
    { k: 'asset', t: 'Activo', left: true },
    { k: 'isin', t: 'ISIN / instrumento', left: true },
    { k: 'quantity', t: 'Cantidad', f: (v, f) => f.num(v) },
    { k: 'price', t: 'Precio', f: (v, f) => f.money(v) },
    { k: 'amount', t: 'Importe', f: (v, f) => f.money(v) },
    { k: 'fee', t: 'Comisión', f: (v, f) => f.money(v) },
  ];

  function cell(tag, text, className) {
    const c = document.createElement(tag);
    c.textContent = text;
    if (className) c.className = className;
    return c;
  }

  /** Link that opens the position's chart in a new tab; it does not trigger the row click. */
  function chartLink(row) {
    const url = window.Calculations.tradingViewUrl(row.ticker, row.isin);
    if (!url) return null;
    const a = document.createElement('a');
    a.className = 'chart-link';
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.title = 'Abrir gráfico en TradingView';
    a.setAttribute('aria-label', `Abrir gráfico de ${row.asset} en TradingView`);
    a.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-7"/></svg>';
    a.addEventListener('click', (e) => e.stopPropagation());
    return a;
  }

  function compare(col, dir) {
    return (a, b) => {
      const x = a[col], y = b[col];
      if (x == null && y == null) return 0;
      if (x == null) return 1;   // empty values always last
      if (y == null) return -1;
      return (typeof x === 'string' ? x.localeCompare(y, 'es') : x - y) * dir;
    };
  }

  function paint(table, cols, rows, key) {
    const st = state[key];
    table.replaceChildren();
    const headRow = table.createTHead().insertRow();
    cols.forEach(c => {
      const th = document.createElement('th');
      th.scope = 'col';
      if (c.left) th.className = 'left';
      if (st.col === c.k) th.setAttribute('aria-sort', st.dir > 0 ? 'ascending' : 'descending');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = c.t + (st.col === c.k ? (st.dir > 0 ? ' ▲' : ' ▼') : '');
      b.addEventListener('click', () => {
        st.dir = st.col === c.k ? -st.dir : (c.left ? 1 : -1);
        st.col = c.k;
        if (key === 'tx') st.page = 0;
        render();
      });
      th.appendChild(b);
      headRow.appendChild(th);
    });
    const tbody = table.createTBody();
    if (!rows.length) {
      const r = tbody.insertRow();
      const td = cell('td', 'Sin datos', 'empty');
      td.colSpan = cols.length;
      r.appendChild(td);
    }
    const sorted = rows.slice().sort(compare(st.col, st.dir));
    const visible = key === 'tx' ? paginate(sorted, st) : sorted;
    visible.forEach(row => {
      const r = tbody.insertRow();
      if (key === 'pos' && row.open === false) r.className = 'closed';
      if (key === 'pos' && row.open !== false && window.Profitability && Profitability.select) {
        r.classList.add('clickable');
        r.title = 'Ver rentabilidad de esta posición';
        r.addEventListener('click', () => Profitability.select(row.isin));
      }
      cols.forEach(c => {
        const v = row[c.k];
        const cls = [c.left ? 'left' : '', c.sign && v != null ? (v >= 0 ? 'pos' : 'neg') : '',
          key === 'tx' && c.k === 'type' ? (v === 'buy' ? 'pos' : 'neg') : ''].filter(Boolean).join(' ');
        const td = cell('td', c.f ? (v == null ? 'n/d' : c.f(v, data.fmt)) : String(v ?? ''), cls);
        const link = key === 'pos' && c.k === 'asset' ? chartLink(row) : null;
        if (link) td.appendChild(link);
        r.appendChild(td);
      });
    });
  }

  function filtered() {
    const asset = document.getElementById('f-asset').value;
    const type = document.getElementById('f-type').value;
    const from = document.getElementById('f-from').value;
    const to = document.getElementById('f-to').value;
    return data.transactions.filter(x =>
      (!asset || x.isin === asset) && (!type || x.type === type) && (!from || x.date >= from) && (!to || x.date <= to));
  }

  // ---------- Pagination ----------

  /** Returns only the rows of the current page and clamps the page if it ends up out of range. */
  function paginate(rows, st) {
    if (!st.perPage) return rows;
    const pages = Math.max(1, Math.ceil(rows.length / st.perPage));
    st.page = Math.min(Math.max(0, st.page), pages - 1);
    return rows.slice(st.page * st.perPage, (st.page + 1) * st.perPage);
  }

  function paintPagination(total) {
    const st = state.tx;
    const $ = (id) => document.getElementById(id);
    const pages = st.perPage ? Math.max(1, Math.ceil(total / st.perPage)) : 1;
    const from = total ? (st.perPage ? st.page * st.perPage + 1 : 1) : 0;
    const to = st.perPage ? Math.min(total, (st.page + 1) * st.perPage) : total;
    $('p-info').textContent = total ? `Mostrando ${from}–${to} de ${total}` : 'Sin resultados';
    $('p-page').textContent = `Página ${st.page + 1} de ${pages}`;
    $('p-first').disabled = $('p-prev').disabled = st.page <= 0;
    $('p-next').disabled = $('p-last').disabled = st.page >= pages - 1;
    $('pagination').hidden = total === 0;
    $('p-size').value = String(st.perPage);
  }

  function goToPage(fn) {
    const st = state.tx;
    const pages = st.perPage ? Math.max(1, Math.ceil(filtered().length / st.perPage)) : 1;
    st.page = Math.min(Math.max(0, fn(st.page, pages)), pages - 1);
    render();
  }

  // ---------- Preset periods ----------

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  /** The same date n months ago; if the target month is shorter, its last day (31 May -> 28 Feb). */
  function subtractMonths(date, n) {
    const last = new Date(date.getFullYear(), date.getMonth() - n + 1, 0).getDate();
    return new Date(date.getFullYear(), date.getMonth() - n, Math.min(date.getDate(), last));
  }

  /** [from, to] range of a quick period; ('', '') means "all time". */
  function periodRange(key, today = new Date()) {
    const y = today.getFullYear(), m = today.getMonth();
    switch (key) {
      case 'month': return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
      case 'last-month': return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
      case '3m': return [iso(subtractMonths(today, 3)), iso(today)];
      case '12m': return [iso(subtractMonths(today, 12)), iso(today)];
      case 'year': return [`${y}-01-01`, `${y}-12-31`];
      case 'last-year': return [`${y - 1}-01-01`, `${y - 1}-12-31`];
      default: return ['', ''];
    }
  }

  function setRange(from, to) {
    document.getElementById('f-from').value = from;
    document.getElementById('f-to').value = to;
    state.tx.page = 0;
    render();
  }

  function syncMonth() {
    const month = document.getElementById('f-month');
    month.disabled = !document.getElementById('f-year').value;
    if (month.disabled) month.value = '';
  }

  function render() {
    paint(document.getElementById('t-pos'), POSITION_COLS, data.positions.filter(p => showClosed || p.open), 'pos');
    const rows = filtered();
    paint(document.getElementById('t-tx'), TRANSACTION_COLS, rows, 'tx');
    paintPagination(rows.length);
  }

  function load(positions, transactions, fmt) {
    data = { positions, transactions, fmt };
    const sel = document.getElementById('f-asset');
    const current = sel.value;
    sel.replaceChildren(new Option('Todos', ''));
    const seen = new Map();
    transactions.forEach(t => seen.set(t.isin, t.asset));
    [...seen].sort((a, b) => a[1].localeCompare(b[1], 'es')).forEach(([isin, name]) => sel.appendChild(new Option(name, isin)));
    sel.value = seen.has(current) ? current : '';

    const yearSel = document.getElementById('f-year');
    const currentYear = yearSel.value;
    const years = [...new Set(transactions.map(t => t.date.slice(0, 4)))].sort().reverse();
    yearSel.replaceChildren(new Option('Todos', ''), ...years.map(a => new Option(a, a)));
    yearSel.value = years.includes(currentYear) ? currentYear : '';
    syncMonth();
    render();
  }

  function init() {
    const $ = (id) => document.getElementById(id);
    const clearPresets = () => { $('f-period').value = ''; $('f-year').value = ''; $('f-month').value = ''; syncMonth(); };

    $('show-closed').addEventListener('change', (e) => { showClosed = e.target.checked; render(); });

    // Asset and type only filter
    ['f-asset', 'f-type'].forEach(id => $(id).addEventListener('change', () => { state.tx.page = 0; render(); }));

    // Manual from/to dates invalidate the presets
    ['f-from', 'f-to'].forEach(id => $(id).addEventListener('change', () => { clearPresets(); state.tx.page = 0; render(); }));

    // Quick period
    $('f-period').addEventListener('change', (e) => {
      $('f-year').value = ''; $('f-month').value = ''; syncMonth();
      setRange(...periodRange(e.target.value));
    });

    // Year and month
    const byYearMonth = () => {
      $('f-period').value = '';
      const y = Number($('f-year').value), m = Number($('f-month').value);
      if (!y) return setRange('', '');
      if (!m) return setRange(`${y}-01-01`, `${y}-12-31`);
      setRange(`${y}-${pad(m)}-01`, iso(new Date(y, m, 0)));
    };
    $('f-year').addEventListener('change', () => { syncMonth(); byYearMonth(); });
    $('f-month').addEventListener('change', byYearMonth);

    // Pagination
    $('p-size').addEventListener('change', (e) => { state.tx.perPage = Number(e.target.value); state.tx.page = 0; render(); });
    $('p-first').addEventListener('click', () => goToPage(() => 0));
    $('p-prev').addEventListener('click', () => goToPage((p) => p - 1));
    $('p-next').addEventListener('click', () => goToPage((p) => p + 1));
    $('p-last').addEventListener('click', () => goToPage((p, total) => total - 1));

    $('filters').addEventListener('reset', () => setTimeout(() => { syncMonth(); state.tx.page = 0; render(); }, 0));
  }

  return { load, init, periodRange, paginate };
})();
