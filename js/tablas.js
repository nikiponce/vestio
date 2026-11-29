/* Tablas con ordenación y filtros. Todo el texto se inserta con textContent (los datos vienen de una hoja). */
window.Tablas = (function () {
  const estado = {
    pos: { col: 'valor', dir: -1 },
    tr: { col: 'fecha', dir: -1, pagina: 0, porPagina: 25 },
  };
  let datos = { posiciones: [], transacciones: [], fmt: null };

  const COLS_POS = [
    { k: 'activo', t: 'Activo', izq: true },
    { k: 'cantidad', t: 'Cantidad', f: (v, f) => f.num(v) },
    { k: 'costeMedio', t: 'Coste medio', f: (v, f) => f.eur(v) },
    { k: 'costeTotal', t: 'Invertido', f: (v, f) => f.eur(v) },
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
        if (clave === 'tr') st.pagina = 0;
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
    const ordenadas = filas.slice().sort(comparar(st.col, st.dir));
    const visibles = clave === 'tr' ? paginar(ordenadas, st) : ordenadas;
    visibles.forEach(f => {
      const r = tbody.insertRow();
      cols.forEach(c => {
        const v = f[c.k];
        const clase = [c.izq ? 'izq' : '', c.signo && v != null ? (v >= 0 ? 'pos' : 'neg') : '',
          clave === 'tr' && c.k === 'tipo' ? (v === 'Compra' ? 'pos' : 'neg') : ''].filter(Boolean).join(' ');
        r.appendChild(celda('td', c.f ? (v == null ? 'n/d' : c.f(v, datos.fmt)) : String(v ?? ''), clase));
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

  // ---------- Paginación ----------

  /** Devuelve solo las filas de la página actual y corrige la página si se queda fuera de rango. */
  function paginar(filas, st) {
    if (!st.porPagina) return filas;
    const paginas = Math.max(1, Math.ceil(filas.length / st.porPagina));
    st.pagina = Math.min(Math.max(0, st.pagina), paginas - 1);
    return filas.slice(st.pagina * st.porPagina, (st.pagina + 1) * st.porPagina);
  }

  function pintarPaginacion(total) {
    const st = estado.tr;
    const $ = (id) => document.getElementById(id);
    const paginas = st.porPagina ? Math.max(1, Math.ceil(total / st.porPagina)) : 1;
    const desde = total ? (st.porPagina ? st.pagina * st.porPagina + 1 : 1) : 0;
    const hasta = st.porPagina ? Math.min(total, (st.pagina + 1) * st.porPagina) : total;
    $('p-info').textContent = total ? `Mostrando ${desde}–${hasta} de ${total}` : 'Sin resultados';
    $('p-pag').textContent = `Página ${st.pagina + 1} de ${paginas}`;
    $('p-ini').disabled = $('p-ant').disabled = st.pagina <= 0;
    $('p-sig').disabled = $('p-fin').disabled = st.pagina >= paginas - 1;
    $('paginacion').hidden = total === 0;
    $('p-tam').value = String(st.porPagina);
  }

  function irAPagina(fn) {
    const st = estado.tr;
    const paginas = st.porPagina ? Math.max(1, Math.ceil(filtradas().length / st.porPagina)) : 1;
    st.pagina = Math.min(Math.max(0, fn(st.pagina, paginas)), paginas - 1);
    render();
  }

  // ---------- Periodos predefinidos ----------

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  /** La misma fecha n meses atrás; si el mes destino es más corto, el último día de ese mes (31 may -> 28 feb). */
  function restarMeses(fecha, n) {
    const ultimo = new Date(fecha.getFullYear(), fecha.getMonth() - n + 1, 0).getDate();
    return new Date(fecha.getFullYear(), fecha.getMonth() - n, Math.min(fecha.getDate(), ultimo));
  }

  /** Rango [desde, hasta] de un periodo rápido; ('', '') es "todo". */
  function rangoPeriodo(clave, hoy = new Date()) {
    const y = hoy.getFullYear(), m = hoy.getMonth();
    switch (clave) {
      case 'mes': return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
      case 'mes-ant': return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
      case '3m': return [iso(restarMeses(hoy, 3)), iso(hoy)];
      case '12m': return [iso(restarMeses(hoy, 12)), iso(hoy)];
      case 'anio': return [`${y}-01-01`, `${y}-12-31`];
      case 'anio-ant': return [`${y - 1}-01-01`, `${y - 1}-12-31`];
      default: return ['', ''];
    }
  }

  function fijarRango(desde, hasta) {
    document.getElementById('f-desde').value = desde;
    document.getElementById('f-hasta').value = hasta;
    estado.tr.pagina = 0;
    render();
  }

  function sincronizarMes() {
    const mes = document.getElementById('f-mes');
    mes.disabled = !document.getElementById('f-anio').value;
    if (mes.disabled) mes.value = '';
  }

  function render() {
    const abiertas = datos.posiciones.filter(p => p.abierta);
    pintar(document.getElementById('t-pos'), COLS_POS, abiertas, 'pos');
    const tr = filtradas();
    pintar(document.getElementById('t-tr'), COLS_TR, tr, 'tr');
    pintarPaginacion(tr.length);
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

    const selAnio = document.getElementById('f-anio');
    const anioActual = selAnio.value;
    const anios = [...new Set(transacciones.map(t => t.fecha.slice(0, 4)))].sort().reverse();
    selAnio.replaceChildren(new Option('Todos', ''), ...anios.map(a => new Option(a, a)));
    selAnio.value = anios.includes(anioActual) ? anioActual : '';
    sincronizarMes();
    render();
  }

  function iniciar() {
    const $ = (id) => document.getElementById(id);
    const limpiarPreajustes = () => { $('f-periodo').value = ''; $('f-anio').value = ''; $('f-mes').value = ''; sincronizarMes(); };

    // Activo y tipo: solo filtran
    ['f-activo', 'f-tipo'].forEach(id => $(id).addEventListener('change', () => { estado.tr.pagina = 0; render(); }));

    // Desde/Hasta manuales: invalidan los preajustes
    ['f-desde', 'f-hasta'].forEach(id => $(id).addEventListener('change', () => { limpiarPreajustes(); estado.tr.pagina = 0; render(); }));

    // Periodo rápido
    $('f-periodo').addEventListener('change', (e) => {
      $('f-anio').value = ''; $('f-mes').value = ''; sincronizarMes();
      fijarRango(...rangoPeriodo(e.target.value));
    });

    // Año y mes
    const porAnioMes = () => {
      $('f-periodo').value = '';
      const y = Number($('f-anio').value), m = Number($('f-mes').value);
      if (!y) return fijarRango('', '');
      if (!m) return fijarRango(`${y}-01-01`, `${y}-12-31`);
      fijarRango(`${y}-${pad(m)}-01`, iso(new Date(y, m, 0)));
    };
    $('f-anio').addEventListener('change', () => { sincronizarMes(); porAnioMes(); });
    $('f-mes').addEventListener('change', porAnioMes);

    // Paginación
    $('p-tam').addEventListener('change', (e) => { estado.tr.porPagina = Number(e.target.value); estado.tr.pagina = 0; render(); });
    $('p-ini').addEventListener('click', () => irAPagina(() => 0));
    $('p-ant').addEventListener('click', () => irAPagina((p) => p - 1));
    $('p-sig').addEventListener('click', () => irAPagina((p) => p + 1));
    $('p-fin').addEventListener('click', () => irAPagina((p, total) => total - 1));

    $('filtros').addEventListener('reset', () => setTimeout(() => { sincronizarMes(); estado.tr.pagina = 0; render(); }, 0));
  }

  return { cargar, iniciar, rangoPeriodo, paginar };
})();
