/* Widget configurator: show/hide, reorder and resize the cards of #widgets. The layout is kept in this browser. */
(function () {
  'use strict';
  const KEY = 'vestio.layout';
  const DEFAULT_ORDER = ['chart', 'watchlist', 'currency', 'position-calc', 'positions', 'transactions'];
  const DEFAULT_SPAN = { chart: 8, watchlist: 4, currency: 4, 'position-calc': 8, positions: 12, transactions: 12 };
  const SPANS = [[3, '1/4'], [4, '1/3'], [6, '1/2'], [8, '2/3'], [9, '3/4'], [12, 'Completo']];

  const grid = document.getElementById('widgets');
  const openBtn = document.getElementById('btn-layout');
  if (!grid || !openBtn) return;
  const cards = {};
  grid.querySelectorAll(':scope > .card[data-section]').forEach(c => { cards[c.dataset.section] = c; });
  const ids = DEFAULT_ORDER.filter(id => cards[id]);
  const defaults = () => ({ order: ids.slice(), span: { ...DEFAULT_SPAN }, off: [] });

  /** Saved layout, tolerant of unknown ids, missing ids and bad values. */
  function load() {
    const d = defaults();
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && typeof s === 'object') {
        if (Array.isArray(s.order)) d.order = [...s.order.filter(id => ids.includes(id)), ...ids.filter(id => !s.order.includes(id))];
        if (s.span && typeof s.span === 'object') ids.forEach(id => { if (SPANS.some(([n]) => n === s.span[id])) d.span[id] = s.span[id]; });
        if (Array.isArray(s.off)) d.off = s.off.filter(id => ids.includes(id));
      }
    } catch (e) { /* no storage or corrupt data */ }
    return d;
  }
  let st = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* no storage */ } };

  function apply() {
    st.order.forEach(id => {
      const c = cards[id];
      grid.appendChild(c); // DOM order = visual order, so keyboard order follows
      c.style.setProperty('--span', st.span[id]);
      c.classList.toggle('is-off', st.off.includes(id));
    });
    window.dispatchEvent(new Event('resize')); // charts re-measure their new width
  }

  const title = (id) => (cards[id].querySelector('h2')?.textContent || id).trim();
  const dialog = document.createElement('dialog');
  dialog.id = 'layout-dialog';
  dialog.setAttribute('aria-labelledby', 'layout-title');
  dialog.innerHTML = '<h2 id="layout-title">Configurar widgets</h2><p class="note">Muestra u oculta cada widget, cambia su orden y su ancho. Los cambios se guardan en este navegador.</p><ul class="lay-list"></ul><div class="lay-actions"><button type="button" class="secondary" id="lay-reset">Restablecer</button><button type="button" id="lay-close">Cerrar</button></div>';
  document.body.appendChild(dialog);
  const list = dialog.querySelector('.lay-list');

  function render(focus) {
    list.replaceChildren(...st.order.map((id, i) => {
      const li = document.createElement('li');
      li.classList.toggle('off', st.off.includes(id));
      const label = document.createElement('label');
      label.className = 'lay-name check';
      const cb = Object.assign(document.createElement('input'), { type: 'checkbox', checked: !st.off.includes(id) });
      cb.addEventListener('change', () => { st.off = cb.checked ? st.off.filter(x => x !== id) : [...st.off, id]; save(); apply(); render(); });
      label.append(cb, title(id));
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', `Ancho de ${title(id)}`);
      SPANS.forEach(([n, t]) => sel.add(new Option(t, n, false, n === st.span[id])));
      sel.addEventListener('change', () => { st.span[id] = Number(sel.value); save(); apply(); });
      const mv = document.createElement('span');
      mv.className = 'lay-move';
      [['up', '↑', 'Subir', -1], ['down', '↓', 'Bajar', 1]].forEach(([k, txt, name, d]) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: txt });
        b.className = 'secondary';
        b.dataset.k = id + k;
        b.setAttribute('aria-label', `${name} ${title(id)}`);
        b.disabled = i + d < 0 || i + d >= st.order.length;
        b.addEventListener('click', () => {
          const o = st.order; [o[i], o[i + d]] = [o[i + d], o[i]];
          save(); apply(); render(id + k);
        });
        mv.appendChild(b);
      });
      li.append(label, sel, mv);
      return li;
    }));
    if (focus) {
      const b = list.querySelector(`[data-k="${focus}"]`);
      (b && !b.disabled ? b : list.querySelector(`[data-k="${focus.replace(/(up|down)$/, k => (k === 'up' ? 'down' : 'up'))}"]`))?.focus();
    }
  }

  openBtn.addEventListener('click', () => { render(); dialog.showModal(); });
  dialog.querySelector('#lay-close').addEventListener('click', () => dialog.close());
  dialog.querySelector('#lay-reset').addEventListener('click', () => { st = defaults(); save(); apply(); render(); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // click on the backdrop

  apply();
})();
