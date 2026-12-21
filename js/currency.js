/* EUR <-> USD converter widget. Pure core works in Node (tests); the browser part wires the card in index.html. */
(function (root) {
  'use strict';

  /** Accepts comma or dot as decimal separator. With both, the last one is the decimal. Empty or invalid -> NaN. */
  function parse(s) {
    s = String(s == null ? '' : s).trim().replace(/\s|€|\$/g, '');
    if (s === '') return NaN;
    const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
    if (c > -1 && d > -1) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else s = s.replace(',', '.');
    return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
  }
  /** rate = USD per 1 EUR. */
  const eurToUsd = (eur, rate) => eur * rate;
  const usdToEur = (usd, rate) => usd / rate;
  const validRate = (r) => Number.isFinite(r) && r > 0;

  const API = { parse, eurToUsd, usdToEur, validRate };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }
  root.Currency = API;

  // ---------- Browser ----------
  const KEY = 'vestio.currency';
  const RATE_URL = 'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD';
  const $ = (id) => document.getElementById(id);
  const money = (cur) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: cur, useGrouping: 'always' });
  const plain = (v, d) => String(Math.round(v * 10 ** d) / 10 ** d).replace('.', ',');

  let st = { a: '100', b: '', rate: '1,08', last: 'a', date: null };
  try { Object.assign(st, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* no storage */ }

  /** `src` is the field being typed in; it is never overwritten. */
  function update(src) {
    const rate = parse($('cv-rate').value);
    const ok = validRate(rate);
    $('cv-rate').classList.toggle('bad', !ok && $('cv-rate').value.trim() !== '');
    $('cv-msg').textContent = ok ? '' : 'Introduce un tipo de cambio mayor que 0.';
    // A new rate recomputes the side the user did not type in last
    const from = src === 'rate' ? st.last : src;
    if (from === 'a') {
      const a = parse($('cv-a').value);
      $('cv-b').value = ok && a >= 0 ? plain(eurToUsd(a, rate), 4) : '';
    } else {
      const b = parse($('cv-b').value);
      $('cv-a').value = ok && b >= 0 ? plain(usdToEur(b, rate), 4) : '';
    }
    st.last = from;
    const a = parse($('cv-a').value), b = parse($('cv-b').value);
    const done = ok && a >= 0 && b >= 0;
    $('cv-result').hidden = !done;
    // The result shows the side that was not typed in
    if (done) {
      $('cv-label').textContent = from === 'a' ? `${money('EUR').format(a)} equivalen a` : `${money('USD').format(b)} equivalen a`;
      $('cv-line').textContent = from === 'a' ? money('USD').format(b) : money('EUR').format(a);
    }
    st.a = $('cv-a').value; st.b = $('cv-b').value; st.rate = $('cv-rate').value;
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* no storage */ }
  }

  async function refresh() {
    const btn = $('cv-refresh');
    btn.disabled = true;
    try {
      const res = await fetch(RATE_URL);
      if (!res.ok) throw new Error(res.status);
      const j = await res.json();
      const r = j && j.rates && j.rates.USD;
      if (!validRate(r)) throw new Error('bad payload');
      $('cv-rate').value = plain(r, 4);
      st.date = j.date;
      $('cv-src').textContent = `Cambio de referencia del BCE (Frankfurter) del ${j.date}. Es editable.`;
      update('rate');
    } catch (e) {
      $('cv-src').textContent = 'No se pudo obtener el cambio actual: se usa el último valor. Puedes escribirlo a mano.';
    } finally { btn.disabled = false; }
  }

  function init() {
    if (!$('cv-a')) return;
    $('cv-a').addEventListener('input', () => update('a'));
    $('cv-b').addEventListener('input', () => update('b'));
    $('cv-rate').addEventListener('input', () => update('rate'));
    $('cv-refresh').addEventListener('click', refresh);
    $('cv-a').value = st.a; $('cv-b').value = st.b; $('cv-rate').value = st.rate;
    update(st.last === 'b' ? 'b' : 'a');
    if (st.date) $('cv-src').textContent = `Último cambio obtenido: ${st.date}. Pulsa Actualizar para refrescarlo.`;
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
