/* Tablas con ordenación y filtros. Todo el texto se inserta con textContent (los datos vienen de una hoja). */
window.Tablas = (function () {
  const estado = {
    pos: { col: 'valor', dir: -1 },
    tr: { col: 'fecha', dir: -1 },
  };
  let datos = { posiciones: [], transacciones: [], fmt: null };

  const COLS_POS = [
    { k: 'activo', t: 'Activo', izq: true },
    { k: 'cantidad', t: 'Cantidad', f: (v, f) => f.num(v) },
    { k: 'costeMedio', t: 'Coste medio', f: (v, f) => f.eur(v) },
    { k: 'precioActual', t: 'Precio actual', f: (v, f) => (v == null ? 'n/d' : f.eur(v)) },
    { k: 'valor', t: 'Valor', f: (v, f) => (v == null ? 'n/d' : f.eur(v)) },
    { k: 'pesoPct', t: '% cartera', f: (v, f) => (v == null ? 'n/d' : f.pct(v, false)) },
    { k: 'rentabilidad', t: 'Rentab. €', f: (v, f) => (v == null ? 'n/d' : f.eur(v)), signo: true },
    { k: 'rentabilidadPct', t: 'Rentab. %', f: (v, f) => (v == null ? 'n/d' : f.pct(v)), signo: true },
  ];
  const COLS_TR = [
    { k: 'fecha', t: 'Fecha', izq: true },
    { k: 'tipo', t: 'Tipo', izq: true },
    { k: 'activo', t: 'Activo', izq: true },
    { k: 'isin', t: 'ISIN / instrumento', izq: true },
    { k: 'cantidad', t: 'Cantidad', f: (v, f) => f.num(v) },
    { k: 'precio', t: 'Precio', f: (v, f) => f.eur(v) },
    { k: 'importe', t: 'Importe', f: (v, f) => f.eur(v) },
    { k: 'comision', t: 'Comisión', f: (v, f) => f.eur(v) },
  ];

  function celda(tag, texto, clase) {
    const c = document.createElement(tag);
    c.textContent = texto;
    if (clase) c.className = clase;
    return c;
  }

  function comparar(col, dir) {
    return (a, b) => {
      const x = a[col], y = b[col];
      if (x == null && y == null) return 0;
      if (x == null) return 1;   // vacíos siempre al final
      if (y == null) return -1;
      return (typeof x === 'string' ? x.localeCompare(y, 'es') : x - y) * dir;
    };
  }

  function pintar(tabla, cols, filas, clave, extra) {
    const st = estado[clave];
    tabla.replaceChildren();
    const thead = tabla.createTHead().insertRow();
    cols.forEach(c => {
      const th = document.createElement('th');
      th.scope = 'col';
      if (c.izq) th.className = 'izq';
      th.setAttribute('aria-sort', st.col === c.k ? (st.dir > 0 ? 'ascending' : 'descending') : 'none');
      if (st.col !== c.k) th.removeAttribute('aria-sort');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = c.t + (st.col === c.k ? (st.dir > 0 ? ' ▲' : ' ▼') : '');
      b.addEventListener('click', () => {
        st.dir = st.col === c.k ? -st.dir : (c.izq ? 1 : -1);
        st.col = c.k;
        render();
      });
      th.appendChild(b);
      thead.appendChild(th);
    });
    const tbody = tabla.createTBody();
    if (!filas.length) {
      const r = tbody.insertRow();
      const td = celda('td', 'Sin datos', 'vacio');
      td.colSpan = cols.length;
      r.appendChild(td);
    }
    filas.slice().sort(comparar(st.col, st.dir)).forEach(f => {
      const r = tbody.insertRow();
      cols.forEach(c => {
        const v = f[c.k];
        const clase = [c.izq ? 'izq' : '', c.signo && v != null ? (v >= 0 ? 'pos' : 'neg') : '',
          clave === 'tr' && c.k === 'tipo' ? (v === 'Compra' ? 'pos' : 'neg') : ''].filter(Boolean).join(' ');
        r.appendChild(celda('td', c.f ? c.f(v, datos.fmt) : String(v ?? ''), clase));
      });
    });
    if (extra) tabla.appendChild(extra);
  }

  function filtradas() {
    const a = document.getElementById('f-activo').value;
    const t = document.getElementById('f-tipo').value;
    const d = document.getElementById('f-desde').value;
    const h = document.getElementById('f-hasta').value;
    return datos.transacciones.filter(x =>
      (!a || x.isin === a) && (!t || x.tipo === t) && (!d || x.fecha >= d) && (!h || x.fecha <= h));
  }

  function render() {
    const abiertas = datos.posiciones.filter(p => p.abierta);
    pintar(document.getElementById('t-pos'), COLS_POS, abiertas, 'pos');
    pintar(document.getElementById('t-tr'), COLS_TR, filtradas(), 'tr');
  }

  function cargar(posiciones, transacciones, fmt) {
    datos = { posiciones, transacciones, fmt };
    const sel = document.getElementById('f-activo');
    const actual = sel.value;
    sel.replaceChildren(new Option('Todos', ''));
    const vistos = new Map();
    transacciones.forEach(t => vistos.set(t.isin, t.activo));
    [...vistos].sort((a, b) => a[1].localeCompare(b[1], 'es')).forEach(([isin, nombre]) => sel.appendChild(new Option(nombre, isin)));
    sel.value = vistos.has(actual) ? actual : '';
    render();
  }

  function iniciar() {
    ['f-activo', 'f-tipo', 'f-desde', 'f-hasta'].forEach(id => document.getElementById(id).addEventListener('change', render));
    document.getElementById('filtros').addEventListener('reset', () => setTimeout(render, 0));
  }

  return { cargar, iniciar };
})();
