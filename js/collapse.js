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

    const apply = (isClosed) => {
      card.classList.toggle('collapsed', isClosed);
      btn.setAttribute('aria-expanded', String(!isClosed));
      body.hidden = isClosed;
      if (!isClosed) window.dispatchEvent(new Event('resize')); // charts drawn while hidden need to re-measure
    };
    apply(closed.includes(key));
    btn.addEventListener('click', () => {
      const isClosed = !card.classList.contains('collapsed');
      closed = closed.filter(k => k !== key);
      if (isClosed) closed.push(key);
      save();
      apply(isClosed);
    });
  });
})();
