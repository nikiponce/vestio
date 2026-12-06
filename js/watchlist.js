/* Watchlist: a TradingView "Market Quotes" widget fed from a sheet tab. Works in the browser and in Node (tests).
   The tab holds TradingView's export format, in one cell or spread over several:
   ###ACCIONES,NASDAQ:AAPL,NASDAQ:MSFT,###ÍNDICES,TVC:SPX
   "###NAME" starts a group; symbols before any group go in "Lista". */
(function (root) {
  'use strict';

  const SYMBOL = /^[A-Za-z0-9_.!-]+:[A-Za-z0-9_.!&-]+$/; // EXCHANGE:TICKER

  function title(s) {
    const t = s.trim().toLowerCase();
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  /** Sheet rows (arrays of cells) -> { groups: [{ name, symbols[] }], ignored: string[] }. */
  function parse(rows) {
    const tokens = [];
    (rows || []).forEach(r => (r || []).forEach(c => {
      if (c != null) String(c).split(/[,\n\r;]+/).forEach(t => { if (t.trim()) tokens.push(t.trim()); });
    }));
    const groups = [];
    const ignored = [];
    let current = null;
    for (const t of tokens) {
      if (t.startsWith('###')) {
        current = { name: title(t.slice(3)) || 'Lista', symbols: [] };
        groups.push(current);
      } else if (SYMBOL.test(t)) {
        if (!current) { current = { name: 'Lista', symbols: [] }; groups.push(current); }
        if (!current.symbols.includes(t)) current.symbols.push(t);
      } else ignored.push(t);
    }
    return { groups: groups.filter(g => g.symbols.length), ignored };
  }

  /** Widget configuration for the groups. */
  function widgetConfig(groups, dark) {
    const symbols = groups.reduce((n, g) => n + g.symbols.length, 0);
    return {
      width: '100%',
      height: Math.min(800, Math.max(300, 90 + 44 * symbols + 40 * groups.length)),
      symbolsGroups: groups.map(g => ({ name: g.name, symbols: g.symbols.map(name => ({ name })) })),
      showSymbolLogo: true,
      colorTheme: dark ? 'dark' : 'light',
      isTransparent: false, // a transparent iframe renders white when the page color-scheme differs
      locale: 'es',
    };
  }

  const API = { parse, widgetConfig };

  // ---------- Browser: render ----------
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }
  root.Watchlist = API;

  let groups = [];
  let drawn = '';

  const isDark = () => (document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : window.matchMedia('(prefers-color-scheme: dark)').matches);

  function draw() {
    const card = document.querySelector('[data-section="watchlist"]');
    const host = document.getElementById('watchlist-widget');
    if (!card || !host) return;
    card.hidden = !groups.length;
    if (!groups.length) { host.replaceChildren(); drawn = ''; return; }
    const cfg = JSON.stringify(widgetConfig(groups, isDark()));
    if (cfg === drawn) return; // same list and theme: don't reload the widget
    drawn = cfg;
    const box = document.createElement('div');
    box.className = 'tradingview-widget-container';
    const inner = document.createElement('div');
    inner.className = 'tradingview-widget-container__widget';
    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-market-quotes.js';
    script.async = true;
    script.textContent = cfg; // the widget script reads its own JSON config
    const copy = document.createElement('div');
    copy.className = 'tradingview-widget-copyright';
    const a = document.createElement('a');
    a.href = 'https://es.tradingview.com/';
    a.target = '_blank';
    a.rel = 'noopener nofollow';
    a.textContent = 'Cotizaciones por TradingView';
    copy.appendChild(a);
    box.append(inner, copy, script);
    host.replaceChildren(box);
  }

  /** Called with the rows of the watchlist tab; returns the symbols that could not be read. */
  function render(rows) {
    const r = parse(rows);
    groups = r.groups;
    draw();
    return r.ignored;
  }

  if (typeof document !== 'undefined') {
    // Redraw when the theme changes (toggle button or system preference)
    new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
  }
  API.render = render;
})(typeof window !== 'undefined' ? window : globalThis);
