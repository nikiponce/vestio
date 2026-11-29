/* Orquestación: carga de datos (Google o ejemplo), cálculo y pintado. */
(function () {
  const $ = (id) => document.getElementById(id);
  const configurado = !!(CONFIG.CLIENT_ID && CONFIG.SPREADSHEET_ID);
  let moneda = 'EUR';
  const carteras = CONFIG.CARTERAS || [];
  let conectado = false;

  function carteraActual() {
    return carteras[Number($('sel-cartera').value)] || carteras[0];
  }

  function iniciarCarteras() {
    if (!configurado || !carteras.length) return;
    const sel = $('sel-cartera');
    carteras.forEach((c, i) => sel.appendChild(new Option(c.nombre, String(i))));
    let guardada = null;
    try { guardada = localStorage.getItem('vestio.cartera'); } catch (e) { /* sin almacenamiento */ }
    const i = carteras.findIndex(c => c.nombre === guardada);
    sel.value = String(i > -1 ? i : 0);
    $('lbl-cartera').hidden = carteras.length < 2;
    sel.addEventListener('change', () => {
      try { localStorage.setItem('vestio.cartera', carteraActual().nombre); } catch (e) { /* sin almacenamiento */ }
      if (conectado) cargarGoogle(false);
    });
  }

  function dinero(v) {
    try { return new Intl.NumberFormat('es-ES', { style: 'currency', currency: moneda }).format(v); }
    catch (e) { return `${new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)} ${moneda}`; } // p. ej. USDT
  }

  const fmt = {
    eur: dinero,
    num: (v) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 6 }).format(v),
    pct: (v, signo = true) => new Intl.NumberFormat('es-ES', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: signo ? 'exceptZero' : 'auto' }).format(v),
  };

  function colorear(el, v) {
    el.classList.remove('pos', 'neg');
    if (v != null && v !== 0) el.classList.add(v > 0 ? 'pos' : 'neg');
  }

  function avisos(lista, esError) {
    const box = $('avisos');
    box.replaceChildren();
    box.classList.toggle('error', !!esError);
    if (!lista.length) { box.hidden = true; return; }
    const ul = document.createElement('ul');
    const MAX = 8;
    if (lista.length > MAX) lista = [...lista.slice(0, MAX), `…y ${lista.length - MAX} avisos más.`];
    lista.forEach(m => { const li = document.createElement('li'); li.textContent = m; ul.appendChild(li); });
    box.appendChild(ul);
    box.hidden = false;
  }

  function pintar(filasTr, filasPr, origen, avisosExtra = []) {
    // Una cartera puede ser un historial de transacciones o una instantánea de posiciones (DEGIRO "Portfolio")
    const instantanea = Calculos.esInstantanea(filasTr);
    let transacciones = [], errores = [], avNorm = [], erroresPr = [], posiciones, resumen, avCalc;
    if (instantanea) {
      ({ posiciones, resumen, avisos: avCalc, errores } = Calculos.posicionesDeInstantanea(filasTr));
    } else {
      ({ transacciones, errores, avisos: avNorm } = Calculos.normalizarFilas(filasTr));
      const pr = Calculos.normalizarPrecios(filasPr);
      erroresPr = pr.errores;
      ({ posiciones, resumen, avisos: avCalc } = Calculos.calcularPosiciones(transacciones, pr.precios));
    }
    moneda = resumen.moneda;
    const eur = (v) => (v == null ? 'n/d' : fmt.eur(v));

    $('k-valor').textContent = eur(resumen.valorTotal);
    $('k-capital').textContent = eur(resumen.capitalInvertido);
    $('k-rent').textContent = eur(resumen.rentabilidad);
    $('k-rent-pct').textContent = resumen.rentabilidadPct == null ? '' : fmt.pct(resumen.rentabilidadPct);
    $('k-real').textContent = eur(resumen.realizado);
    colorear($('k-rent'), resumen.rentabilidad);
    colorear($('k-rent-pct'), resumen.rentabilidad);
    colorear($('k-real'), resumen.realizado);

    Graficos.render(posiciones, Calculos.serieCapital(transacciones, resumen.tasas), fmt);
    Tablas.cargar(posiciones, transacciones, fmt);

    const lista = [
      ...avisosExtra,
      ...errores.map(e => `Fila ${e.fila} ignorada: ${e.motivo}.`),
      ...erroresPr.map(e => `Precios fila ${e.fila}: ${e.motivo}.`),
      ...avNorm,
      ...avCalc,
    ];
    if (!instantanea && !transacciones.length) lista.unshift('No hay transacciones válidas en la hoja.');
    avisos(lista, false);
    $('estado').textContent = `${origen} · ${instantanea ? posiciones.length + ' posiciones (instantánea)' : transacciones.length + ' transacciones'} · actualizado ${new Date().toLocaleString('es-ES')}`;
  }

  function demo() {
    pintar(DATOS_EJEMPLO.transacciones, DATOS_EJEMPLO.precios, 'Datos de ejemplo');
  }

  async function cargarGoogle(conectar) {
    const btns = [$('btn-conectar'), $('btn-actualizar'), $('sel-cartera')];
    btns.forEach(b => (b.disabled = true));
    try {
      if (conectar) await Auth.conectar();
      if (!carteras.length) throw new Error('Define al menos una cartera en CARTERAS (js/config.js).');
      const cartera = carteraActual();
      const { transacciones, precios, avisos: avSheets } = await Sheets.leer(cartera);
      conectado = true;
      pintar(transacciones, precios, `Google Sheets · ${cartera.nombre}`, avSheets);
      $('btn-conectar').hidden = true;
      $('btn-actualizar').hidden = false;
    } catch (e) {
      avisos([e.message || 'Error al leer la hoja.'], true);
    } finally {
      btns.forEach(b => (b.disabled = false));
    }
  }

  Tablas.iniciar();
  iniciarCarteras();
  $('btn-demo').addEventListener('click', demo);
  $('btn-conectar').addEventListener('click', () => {
    if (!configurado) return avisos(['Rellena CLIENT_ID y SPREADSHEET_ID en js/config.js para conectar con tu hoja.'], true);
    cargarGoogle(true);
  });
  $('btn-actualizar').addEventListener('click', () => cargarGoogle(false));

  demo();
  if (!configurado) $('estado').textContent += ' · configura js/config.js para usar tu hoja';
})();
