/* Orchestration: data loading (Google or sample), calculation and rendering. */
(function () {
  const $ = (id) => document.getElementById(id);
  const configured = !!(CONFIG.CLIENT_ID && CONFIG.SPREADSHEET_ID);
  let currency = 'EUR';
  const portfolios = CONFIG.PORTFOLIOS || [];
  let connected = false;

  function currentPortfolio() {
    return portfolios[Number($('sel-portfolio').value)] || portfolios[0];
  }

  function initPortfolios() {
    if (!configured || !portfolios.length) return;
    const sel = $('sel-portfolio');
    portfolios.forEach((p, i) => sel.appendChild(new Option(p.name, String(i))));
    let saved = null;
    try { saved = localStorage.getItem('vestio.portfolio'); } catch (e) { /* no storage */ }
    const i = portfolios.findIndex(p => p.name === saved);
    sel.value = String(i > -1 ? i : 0);
    $('lbl-portfolio').hidden = portfolios.length < 2;
    sel.addEventListener('change', () => {
      try { localStorage.setItem('vestio.portfolio', currentPortfolio().name); } catch (e) { /* no storage */ }
      if (connected) loadFromGoogle(false);
    });
  }

  let hidden = false; // amounts obfuscated
  try { hidden = localStorage.getItem('vestio.hideAmounts') === '1'; } catch (e) { /* no storage */ }
  let lastPaint = null;
  const MASK = '••••••';

  function money(v) {
    if (hidden) return MASK;
    try { return new Intl.NumberFormat('es-ES', { style: 'currency', currency, useGrouping: 'always' }).format(v); }
    catch (e) { return `${new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }).format(v)} ${currency}`; } // e.g. USDT
  }

  const fmt = {
    money,
    num: (v) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 6, useGrouping: 'always' }).format(v),
    pct: (v, sign = true) => new Intl.NumberFormat('es-ES', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: sign ? 'exceptZero' : 'auto' }).format(v),
  };

  function colorize(el, v) {
    el.classList.remove('pos', 'neg');
    if (v != null && v !== 0) el.classList.add(v > 0 ? 'pos' : 'neg');
  }

  function showNotices(list, isError, ignored = []) {
    const box = $('notices');
    box.replaceChildren();
    box.classList.toggle('error', !!isError);
    if (!list.length && !ignored.length) { box.hidden = true; return; }
    const ul = document.createElement('ul');
    const MAX = 8;
    if (list.length > MAX) list = [...list.slice(0, MAX), `…y ${list.length - MAX} avisos más.`];
    list.forEach(m => { const li = document.createElement('li'); li.textContent = m; ul.appendChild(li); });
    if (list.length) box.appendChild(ul);
    if (ignored.length) { // every ignored row, no cap: this is what explains missing transactions
      const det = document.createElement('details');
      const sum = document.createElement('summary');
      sum.textContent = `${ignored.length} filas ignoradas (no aparecen en el panel)`;
      const ul2 = document.createElement('ul');
      ignored.forEach(e => { const li = document.createElement('li'); li.textContent = `Fila ${e.row}: ${e.reason}`; ul2.appendChild(li); });
      det.append(sum, ul2);
      box.appendChild(det);
    }
    box.hidden = false;
  }

  function paint(txRows, priceRows, source, extraNotices = []) {
    lastPaint = [txRows, priceRows, source, extraNotices];
    // A portfolio is either a transaction history or a positions snapshot (DEGIRO "Portfolio")
    const snapshot = Calculations.isSnapshot(txRows);
    let savebacks = [], transactions = [], dividends = [], errors = [], normWarnings = [], priceErrors = [], positions, summary, calcWarnings;
    if (snapshot) {
      ({ positions, summary, warnings: calcWarnings, errors } = Calculations.positionsFromSnapshot(txRows));
    } else {
      ({ transactions, dividends, errors, warnings: normWarnings, savebacks = [] } = Calculations.normalizeRows(txRows));
      const pr = Calculations.normalizePrices(priceRows);
      priceErrors = pr.errors;
      ({ positions, summary, warnings: calcWarnings } = Calculations.calculatePositions(transactions, pr.prices, dividends));
    }
    currency = summary.currency;
    const show = (v) => (v == null ? 'n/d' : fmt.money(v));

    $('k-value').textContent = show(summary.totalValue);
    $('k-capital').textContent = show(summary.investedCapital);
    $('k-gain').textContent = show(summary.gain);
    $('k-gain-pct').textContent = summary.gainPct == null ? '' : fmt.pct(summary.gainPct);
    $('k-realized').textContent = show(summary.realized);
    $('k-dividends').textContent = show(summary.dividends);
    colorize($('k-gain'), summary.gain);
    colorize($('k-gain-pct'), summary.gain);
    colorize($('k-realized'), summary.realized);
    // Quantfury: latent result plus what was already gained in the partial sales of positions still open
    const showNet = summary.partialOpen != null && summary.gain != null;
    $('kpi-net').hidden = !showNet;
    if (showNet) {
      const diff = summary.gain + summary.partialOpen;
      $('k-gain-net').textContent = fmt.money(diff);
      colorize($('k-gain-net'), diff);
      $('k-partial-open').textContent = fmt.money(summary.partialOpen);
      colorize($('k-partial-open'), summary.partialOpen);
    }
    // Other portfolios: latent plus realized (dividends included), the figure the Trade Republic app shows
    const showTotal = !showNet && summary.gain != null && summary.realized != null;
    $('kpi-total').hidden = !showTotal;
    if (showTotal) {
      const total = summary.gain + summary.realized;
      $('k-total').textContent = fmt.money(total);
      colorize($('k-total'), total);
    }

    const sb = Calculations.savebackSummary(savebacks, positions);
    $('saveback').hidden = !sb.count;
    if (sb.count) {
      $('sb-gross').textContent = show(sb.gross);
      $('sb-meta').textContent = `${sb.count} compras sin comisión · ${fmt.money(sb.tax)} retenidos · ${fmt.money(sb.net)} invertidos`;
      $('sb-value').textContent = show(sb.value);
      $('sb-gain').textContent = show(sb.gain);
      $('sb-gain-pct').textContent = sb.gainPct == null ? '' : fmt.pct(sb.gainPct);
      colorize($('sb-gain'), sb.gain);
      colorize($('sb-gain-pct'), sb.gain);
    }

    // The latest point uses current prices, but only if every open position has one
    const allPriced = positions.filter(p => p.open).every(p => p.value != null);
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    Charts.render(
      Calculations.valueSeries(transactions, summary.rates, allPriced && positions.some(p => p.open) ? summary.totalValue : null, todayIso), fmt);
    Tables.load(positions, transactions, fmt);
    Profitability.setPositions(positions, transactions, fmt);

    const notices = [
      ...extraNotices,
      ...priceErrors.map(e => `Precios fila ${e.row}: ${e.reason}.`),
      ...normWarnings,
      ...calcWarnings,
    ];
    if (!snapshot && !transactions.length) notices.unshift('No hay transacciones válidas en la hoja.');
    showNotices(notices, false, errors);
    $('status').textContent = `${source} · ${snapshot ? positions.length + ' posiciones (instantánea)' : transactions.length + ' transacciones'} · actualizado ${new Date().toLocaleString('es-ES')}`;
  }

  /** Plays a one-off CSS animation class on <html> (see "Motion" in styles.css). */
  function play(cls, ms) {
    const root = document.documentElement;
    root.classList.remove(cls);
    void root.offsetWidth; // restart the animation if it was still running
    root.classList.add(cls);
    setTimeout(() => root.classList.remove(cls), ms);
  }

  function showSample() {
    Watchlist.render(SAMPLE_DATA.watchlist);
    paint(SAMPLE_DATA.transactions, SAMPLE_DATA.prices, 'Datos de ejemplo');
  }

  async function loadFromGoogle(connect) {
    const controls = [$('btn-connect'), $('btn-refresh'), $('sel-portfolio')];
    controls.forEach(b => (b.disabled = true));
    $('btn-refresh').classList.add('busy');
    document.querySelector('main').classList.add('loading');
    let ok = false;
    try {
      if (connect) await Auth.connect();
      if (!portfolios.length) throw new Error('Define al menos una cartera en PORTFOLIOS (js/config.js).');
      const portfolio = currentPortfolio();
      const { transactions, prices, watchlist, warnings } = await Sheets.read(portfolio);
      connected = true;
      const badSymbols = Watchlist.render(Watchlist.parse(watchlist).groups.length ? watchlist : SAMPLE_DATA.watchlist);
      if (badSymbols.length) warnings.push(`Lista de seguimiento: no se reconocen ${badSymbols.slice(0, 5).join(', ')}${badSymbols.length > 5 ? '…' : ''} (formato BOLSA:TICKER).`);
      paint(transactions, prices, `Google Sheets · ${portfolio.name}`, warnings);
      $('btn-connect').hidden = true;
      $('btn-refresh').hidden = false;
      ok = true;
    } catch (e) {
      showNotices([e.message || 'Error al leer la hoja.'], true);
    } finally {
      controls.forEach(b => (b.disabled = false));
      $('btn-refresh').classList.remove('busy');
      document.querySelector('main').classList.remove('loading');
      if (ok) play('anim-refresh', 900);
    }
  }

  function initTheme() {
    const btn = $('btn-theme');
    const root = document.documentElement;
    const isDark = () => (root.dataset.theme
      ? root.dataset.theme === 'dark'
      : window.matchMedia('(prefers-color-scheme: dark)').matches);
    const SUN = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
    const MOON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
    const update = () => {
      const dark = isDark();
      btn.innerHTML = dark ? SUN : MOON; // static markup, no user data
      btn.setAttribute('aria-pressed', String(dark));
      btn.title = btn.ariaLabel = dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
    };
    btn.addEventListener('click', () => {
      const theme = isDark() ? 'light' : 'dark';
      const swap = () => {
        root.dataset.theme = theme;
        try { localStorage.setItem('vestio.theme', theme); } catch (e) { /* no storage */ }
        update();
        Charts.refresh();
      };
      // Cross-fade the whole page when the browser supports it; otherwise a colour transition
      if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(swap);
      else { play('anim-theme', 450); swap(); }
      btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
    });
    update();
  }

  function initPrivacy() {
    const btn = $('btn-privacy');
    const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19C5.6 19 2 12 2 12a18 18 0 0 1 4.1-5M9.9 5.2A9.7 9.7 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2M2 2l20 20"/></svg>';
    const update = () => {
      btn.innerHTML = hidden ? EYE_OFF : EYE; // static markup, no user data
      btn.setAttribute('aria-pressed', String(hidden));
      btn.title = btn.ariaLabel = hidden ? 'Mostrar importes' : 'Ocultar importes';
    };
    btn.addEventListener('click', () => {
      hidden = !hidden;
      try { localStorage.setItem('vestio.hideAmounts', hidden ? '1' : '0'); } catch (e) { /* no storage */ }
      update();
      play('anim-reveal', 600);
      btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
      if (lastPaint) paint(...lastPaint);
    });
    update();
  }

  // Hover de tabla: resalta la fila (CSS) y la columna (clase col-hover en las celdas del mismo índice)
  function initTableHover() {
    ['t-pos', 't-tx'].forEach(id => {
      const t = $(id);
      let col = -1;
      const clear = () => { t.querySelectorAll('.col-hover').forEach(c => c.classList.remove('col-hover')); col = -1; };
      t.addEventListener('mouseover', e => {
        const cell = e.target.closest('td, th');
        if (!cell || !t.contains(cell)) return;
        if (cell.cellIndex === col) return;
        clear();
        col = cell.cellIndex;
        for (const r of t.rows) if (r.cells.length === t.rows[0].cells.length) r.cells[col].classList.add('col-hover');
      });
      t.addEventListener('mouseleave', clear);
    });
  }

  initTheme();
  initPrivacy();
  initTableHover();
  Charts.init();
  Profitability.init();
  Tables.init();
  initPortfolios();
  $('btn-sample').addEventListener('click', () => { showSample(); play('anim-refresh', 900); });
  $('btn-connect').addEventListener('click', () => {
    if (!configured) return showNotices(['Rellena CLIENT_ID y SPREADSHEET_ID en js/config.js para conectar con tu hoja.'], true);
    loadFromGoogle(true);
  });
  $('btn-refresh').addEventListener('click', () => loadFromGoogle(false));

  showSample();
  if (!configured) $('status').textContent += ' · configura js/config.js para usar tu hoja';
})();
