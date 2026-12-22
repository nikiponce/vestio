/* Single-position profitability calculator: buy/sell prices and dates, quantity, commissions, target return. */
(function (root) {
  const DAY = 86400000;
  const isoToMs = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? Date.parse(d + 'T00:00:00Z') : NaN);

  /** Total cost of the position: buy price x quantity, plus commissions when they are included. */
  function tradeCost(i) {
    const q = Math.max(0, Number(i.quantity) || 0);
    return (Number(i.buyPrice) || 0) * q + (i.includeFees ? Math.max(0, Number(i.fees) || 0) : 0);
  }

  /** Result of buying and selling one position: gain, simple return and annualized return. */
  function trade(i) {
    const q = Math.max(0, Number(i.quantity) || 0);
    const cost = tradeCost(i);
    const proceeds = (Number(i.sellPrice) || 0) * q;
    const gain = proceeds - cost;
    const rate = cost > 0 ? gain / cost : null;
    const days = (isoToMs(i.sellDate) - isoToMs(i.buyDate)) / DAY;
    const annualized = rate != null && days > 0 && rate > -1 ? Math.pow(1 + rate, 365 / days) - 1 : null;
    return { cost, proceeds, gain, rate, days: Number.isFinite(days) ? days : null, annualized };
  }

  /** Sell price that gives a target total return (a fraction: 0.32 = 32 %) on the same cost basis as trade(). */
  function priceForReturn(i, rate) {
    const q = Math.max(0, Number(i.quantity) || 0);
    return q > 0 ? (tradeCost(i) * (1 + rate)) / q : null;
  }

  const API = { trade, priceForReturn };

  if (typeof document !== 'undefined') {
    const $ = (id) => document.getElementById(id);
    let fmt = { money: (v) => String(Math.round(v)) };
    const colorize = (el, v) => {
      el.classList.remove('pos', 'neg');
      if (v) el.classList.add(v > 0 ? 'pos' : 'neg');
    };

    const TFIELDS = ['buyPrice', 'sellPrice', 'buyDate', 'sellDate', 'quantity', 'fees'];
    let positions = [], transactions = [], selected = null;
    const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const round = (v, n) => Math.round(v * 10 ** n) / 10 ** n;
    const num = (id) => { const v = $(id).value.trim().replace(',', '.'); return v === '' ? NaN : Number(v); };

    function readTrade() {
      return {
        buyPrice: num('pos-buyPrice'), sellPrice: num('pos-sellPrice'), quantity: num('pos-quantity'), fees: num('pos-fees'),
        buyDate: $('pos-buyDate').value, sellDate: $('pos-sellDate').value, includeFees: true,
      };
    }

    /** Recalculates the outputs; `except` is the field being typed in, which must not be overwritten. */
    function recalcTrade(except) {
      const i = readTrade();
      const r = trade(i);
      if (except !== 'rate') $('pos-rate').value = r.rate == null ? '' : String(round(r.rate * 100, 2));
      $('pos-annual').value = r.annualized == null ? '' : String(round(r.annualized * 100, 2));
      $('pos-cost').textContent = fmt.money(r.cost);
      $('pos-proceeds').textContent = fmt.money(r.proceeds);
      $('pos-gain').textContent = fmt.money(r.gain);
      $('pos-days').textContent = r.days == null ? 'n/d' : `${Math.round(r.days)} días`;
      colorize($('pos-gain'), r.gain);
    }

    function fillFromPosition(p) {
      const buys = transactions.filter(t => t.isin === p.isin && t.type === 'buy').map(t => t.date).sort();
      $('pos-buyPrice').value = p.avgPrice > 0 ? String(round(p.avgPrice, 4)) : '';
      $('pos-sellPrice').value = p.currentPrice != null ? String(round(p.currentPrice, 4)) : '';
      $('pos-quantity').value = String(round(p.quantity, 6));
      $('pos-fees').value = String(round(p.fees || 0, 2));
      $('pos-buyDate').value = buys.length ? buys[0].slice(0, 10) : '';
      $('pos-sellDate').value = todayIso();
      // Without a known current price, the sell price is left for the user to type
      recalcTrade();
    }

    /** Called after each paint with the open positions and the transactions of the portfolio. */
    function setPositions(pos, tx, f) {
      fmt = f;
      positions = pos.filter(p => p.open && p.quantity > 0 && p.avgPrice != null);
      transactions = tx;
      const sel = $('pos-select');
      const prev = selected;
      sel.replaceChildren(...positions.map((p, k) => new Option(p.asset, String(k))));
      $('pos-form').hidden = !positions.length;
      $('pos-empty').hidden = !!positions.length;
      if (!positions.length) { selected = null; return; }
      const k = positions.findIndex(p => p.isin === prev);
      sel.value = String(k > -1 ? k : 0);
      selected = positions[Number(sel.value)].isin;
      if (k === -1) fillFromPosition(positions[0]); else recalcTrade();
    }

    /** Selects an open position (e.g. from a table row click), reloads its data and scrolls to the calculator. */
    function select(isin) {
      const k = positions.findIndex(p => p.isin === isin);
      if (k === -1) return false;
      $('pos-select').value = String(k);
      selected = isin;
      fillFromPosition(positions[k]);
      const card = $('pos-form').closest('.card');
      if (card.classList.contains('is-off')) return true; // hidden on purpose from the widget configurator
      if (card.classList.contains('collapsed')) card.querySelector('.collapse-toggle')?.click(); // unfold it
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return true;
    }

    function init() {
      if (!$('pos-select')) return;
      $('pos-select').addEventListener('change', () => {
        const p = positions[Number($('pos-select').value)];
        if (p) { selected = p.isin; fillFromPosition(p); }
      });
      TFIELDS.forEach(f => $('pos-' + f).addEventListener('input', () => {
        recalcTrade();
        // Cost basis changed: keep the target return field in step with the new sell price
      }));
      // Typing a target return sets the sell price that achieves it
      $('pos-rate').addEventListener('input', () => {
        const rate = num('pos-rate') / 100;
        if (!Number.isFinite(rate)) return;
        const price = priceForReturn(readTrade(), rate);
        if (price != null) { $('pos-sellPrice').value = String(round(price, 4)); recalcTrade('rate'); }
      });
      $('pos-reset').addEventListener('click', () => { const p = positions[Number($('pos-select').value)]; if (p) fillFromPosition(p); });
    }

    API.setPositions = setPositions;
    API.select = select;
    API.init = init;
  }

  root.Profitability = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
