/* Collapsible sections: each .card[data-section] folds under its title; the state is kept in this browser. */
(function () {
  const KEY = 'vestio.collapsed';
  let closed = [];
  try { closed = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { /* no storage */ }
  if (!Array.isArray(closed)) closed = [];

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(closed)); } catch (e) { /* no storage */ }
  }

  document.querySelectorAll('.card[data-section]').forEach(card => {
    const key = card.dataset.section;
    const h2 = card.querySelector('h2');
    if (!h2) return;
    const body = document.createElement('div');
    body.className = 'card-body';
    while (h2.nextSibling) body.appendChild(h2.nextSibling);
    card.appendChild(body);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'collapse-toggle';
    btn.replaceChildren(...h2.childNodes); // keeps the section icon
    h2.replaceChildren(btn);

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let running = null;
    /** Folds or unfolds the body; `animate` is false for the initial state and for reduced motion. */
    const apply = (isClosed, animate) => {
      card.classList.toggle('collapsed', isClosed);
      btn.setAttribute('aria-expanded', String(!isClosed));
      const from = body.hidden ? 0 : body.offsetHeight; // current height, also mid-animation
      if (running) running.cancel();
      running = null;
      if (!animate || calm.matches) {
        body.hidden = isClosed;
        if (!isClosed) window.dispatchEvent(new Event('resize')); // charts drawn while hidden need to re-measure
        return;
      }
      body.hidden = false;
      const to = isClosed ? 0 : body.scrollHeight;
      body.style.overflow = 'hidden';
      running = body.animate(
        [{ height: from + 'px', opacity: isClosed ? 1 : 0 }, { height: to + 'px', opacity: isClosed ? 0 : 1 }],
        { duration: 240, easing: 'cubic-bezier(.4, 0, .2, 1)' });
      const a = running;
      a.onfinish = () => {
        if (running !== a) return;
        running = null;
        body.style.overflow = '';
        body.hidden = isClosed;
        if (!isClosed) window.dispatchEvent(new Event('resize'));
      };
    };
    apply(closed.includes(key), false);
    btn.addEventListener('click', () => {
      const isClosed = !card.classList.contains('collapsed');
      closed = closed.filter(k => k !== key);
      if (isClosed) closed.push(key);
      save();
      apply(isClosed, true);
      card.classList.remove('bump'); void card.offsetWidth; card.classList.add('bump'); // symbol effect del chevron
    });
  });
})();
