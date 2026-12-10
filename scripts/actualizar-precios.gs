/**
 * Vestio: rellena la pestaña de precios por ISIN, en EUR.
 * Se pega en Extensiones → Apps Script de la hoja de cálculo (no se ejecuta desde el panel).
 *
 * Fuentes: Lang & Schwarz (acciones, ETF y ETC) y, si no hay precio, Financial Times (fondos).
 * Busca los ISIN en cualquier fila y escribe en las columnas que la fila 1 llama `precio_actual` (o `precio`),
 * `divisa` y `fecha_precio` (las crea si faltan). Las filas sin ISIN no se tocan.
 * Si una fuente falla se conserva el precio anterior y el motivo queda en una nota de la celda.
 */

const GID_PRECIOS = 108227344; // el mismo PRICES_GID de js/config.js; si no existe se busca por nombre
const PESTANA_PRECIOS = 'Precios';

const OPCIONES = {
  muteHttpExceptions: true,
  followRedirects: true,
  headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0 Safari/537.36' },
};

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Vestio')
    .addItem('Actualizar precios ahora', 'actualizarPrecios')
    .addItem('Activar actualización cada hora', 'activarCadaHora')
    .addItem('Desactivar actualización automática', 'desactivarActualizacion')
    .addToUi();
}

function actualizarPrecios() {
  const libro = SpreadsheetApp.getActive();
  const hoja = libro.getSheets().find(h => h.getSheetId() === GID_PRECIOS) || libro.getSheetByName(PESTANA_PRECIOS);
  if (!hoja) throw new Error(`No existe la pestaña de precios (gid ${GID_PRECIOS} ni nombre "${PESTANA_PRECIOS}").`);
  const ultimaFila = hoja.getLastRow();
  if (ultimaFila < 2) return;

  // Las columnas de destino las marca la fila 1, que es la cabecera que lee el panel.
  // misma limpieza que el panel: "Precio actual" y "precio_actual" son la misma cabecera
  const limpiar = (h) => String(h).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const cabeceras = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(limpiar);
  const buscar = (nombres) => nombres.map(n => cabeceras.indexOf(n)).find(i => i > -1);
  const crear = (nombre) => { hoja.getRange(1, cabeceras.length + 1).setValue(nombre); cabeceras.push(nombre); return cabeceras.length - 1; };
  const colPrecio = (buscar(['precio_actual', 'precio']) ?? crear('precio_actual')) + 1;
  const colDivisa = (buscar(['divisa', 'moneda']) ?? crear('divisa')) + 1;
  const colFecha = (buscar(['fecha_precio', 'fecha']) ?? crear('fecha_precio')) + 1;

  // Los ISIN se buscan en cualquier fila y columna: la tabla puede empezar más abajo de otras filas de precios.
  const ES_ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
  const datos = hoja.getRange(2, 1, ultimaFila - 1, hoja.getLastColumn()).getValues();
  const hoy = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const CLAVES = ['isin', 'instrumento', 'nombre', 'ticker']; // columnas por las que el panel encuentra un precio
  let correctos = 0, encontrados = 0;
  const fallos = [];
  const columnasIsin = new Set();

  datos.forEach((valores, i) => {
    const c = valores.findIndex(v => ES_ISIN.test(String(v).trim().toUpperCase()));
    if (c < 0) return; // filas sin ISIN (otras carteras, tipos de cambio, cabeceras intermedias)
    const isin = String(valores[c]).trim().toUpperCase();
    const fila = i + 2;
    encontrados++;
    columnasIsin.add(c);
    const celdaPrecio = hoja.getRange(fila, colPrecio);
    const r = buscarPrecio(isin);
    if (r.precio > 0) {
      celdaPrecio.setValue(r.precio).setNote(`Fuente: ${r.fuente}`);
      hoja.getRange(fila, colDivisa).setValue(r.divisa);
      hoja.getRange(fila, colFecha).setValue(hoy);
      correctos++;
    } else {
      celdaPrecio.setNote(`Sin actualizar el ${hoy}: ${r.error}. Se conserva el valor anterior.`);
      fallos.push(`${isin}: ${r.error}`);
    }
    Utilities.sleep(300); // sin prisa con las webs de origen
  });

  Logger.log(`Pestaña "${hoja.getName()}": ${encontrados} ISIN encontrados. Precio en la columna ${colPrecio}, divisa en la ${colDivisa}, fecha en la ${colFecha}.`);
  columnasIsin.forEach(c => {
    if (!CLAVES.includes(cabeceras[c])) Logger.log(`AVISO: los ISIN están en la columna ${c + 1}, cuya cabecera en la fila 1 es "${cabeceras[c] || '(vacía)'}". El panel solo los encontrará si esa cabecera es isin, instrumento, nombre o ticker.`);
  });
  Logger.log(`${correctos} precios actualizados, ${fallos.length} sin actualizar.`);
  fallos.forEach(f => Logger.log(f));
}

/** Lang & Schwarz primero; si no da precio, Financial Times. */
function buscarPrecio(isin) {
  const ls = intentar(() => precioLangSchwarz(isin));
  if (ls.precio > 0) return ls;
  const ft = intentar(() => precioFinancialTimes(isin));
  if (ft.precio > 0) return ft;
  return { error: `Lang & Schwarz: ${ls.error}; Financial Times: ${ft.error}` };
}

function intentar(f) {
  try { return f(); } catch (e) { return { error: String(e.message || e) }; }
}

/** Precio medio en EUR de un valor cotizado, por ISIN. */
function precioLangSchwarz(isin) {
  const r = UrlFetchApp.fetch(`https://www.ls-tc.de/de/aktie/${isin}`, OPCIONES);
  if (r.getResponseCode() !== 200) return { error: `HTTP ${r.getResponseCode()}` };
  const m = r.getContentText().match(/field="mid"[^>]*>([^<]+)</);
  if (!m) return { error: 'sin precio' };
  // formato alemán: "1.342,4000" -> 1342.4
  const precio = Number(m[1].trim().replace(/\./g, '').replace(',', '.'));
  return precio > 0 ? { precio, divisa: 'EUR', fuente: 'Lang & Schwarz' } : { error: `precio no válido (${m[1].trim()})` };
}

/** Valor liquidativo de un fondo, por ISIN. */
function precioFinancialTimes(isin) {
  const r = UrlFetchApp.fetch(`https://markets.ft.com/data/funds/tearsheet/summary?s=${isin}:EUR`, OPCIONES);
  if (r.getResponseCode() !== 200) return { error: `HTTP ${r.getResponseCode()}` };
  const m = r.getContentText().match(/Price \((\w+)\)<\/span><span class="mod-ui-data-list__value">([^<]+)</);
  if (!m) return { error: 'sin precio' };
  const precio = Number(m[2].replace(/,/g, ''));
  return precio > 0 ? { precio, divisa: m[1], fuente: 'Financial Times' } : { error: `precio no válido (${m[2]})` };
}

function activarCadaHora() {
  desactivarActualizacion();
  ScriptApp.newTrigger('actualizarPrecios').timeBased().everyHours(1).create();
}

function desactivarActualizacion() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'actualizarPrecios')
    .forEach(t => ScriptApp.deleteTrigger(t));
}
