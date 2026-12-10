/**
 * Vestio: rellena la pestaña de precios por ISIN, en EUR.
 * Se pega en Extensiones → Apps Script de la hoja de cálculo (no se ejecuta desde el panel).
 *
 * Fuentes: Lang & Schwarz (acciones, ETF y ETC) y, si no hay precio, Financial Times (fondos).
 * Desde la fila PRIMERA_FILA_DATOS busca los ISIN y escribe SOLO en las columnas `precio_actual`, `divisa` y
 * `fecha_precio` de la última cabecera (fila con `isin` y `precio_actual`) que tenga por encima. No crea columnas
 * ni toca ninguna otra (ticker, precio_googlefinance…). Las filas sin ISIN no se tocan.
 * Si una fuente falla se conserva el precio anterior y el motivo queda en una nota de la celda.
 */

const GID_PRECIOS = 108227344; // el mismo PRICES_GID de js/config.js; si no existe se busca por nombre
const PESTANA_PRECIOS = 'Precios';
const PRIMERA_FILA_DATOS = 233; // la tabla de precios por ISIN empieza aquí; las filas de encima no se tocan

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
  if (ultimaFila < PRIMERA_FILA_DATOS) return;

  // misma limpieza que el panel: "Precio actual" y "precio_actual" son la misma cabecera
  const limpiar = (h) => String(h).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const ES_ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
  const todo = hoja.getRange(1, 1, ultimaFila, hoja.getLastColumn()).getValues();
  const hoy = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  let correctos = 0, encontrados = 0;
  const fallos = [];

  // Las columnas salen de la cabecera VIGENTE: la última fila por encima que tenga `isin` y `precio_actual`
  // (la tabla que empieza en PRIMERA_FILA_DATOS puede tener su propia cabecera distinta de la fila 1).
  // Solo se escribe en las columnas precio_actual, divisa y fecha_precio de esa cabecera: nunca se crean ni se tocan otras.
  let cab = null;
  todo.forEach((valores, i) => {
    const fila = i + 1;
    const limpias = valores.map(limpiar);
    if (limpias.includes('isin') && limpias.includes('precio_actual')) {
      cab = { isin: limpias.indexOf('isin'), precio: limpias.indexOf('precio_actual') + 1,
        divisa: limpias.indexOf('divisa') + 1, fecha: limpias.indexOf('fecha_precio') + 1 }; // 0 = no existe: no se escribe
      return;
    }
    if (fila < PRIMERA_FILA_DATOS || !cab) return;
    const isin = String(valores[cab.isin] == null ? '' : valores[cab.isin]).trim().toUpperCase();
    if (!ES_ISIN.test(isin)) return; // filas vacías o sin ISIN
    encontrados++;
    const celdaPrecio = hoja.getRange(fila, cab.precio);
    const r = buscarPrecio(isin);
    if (r.precio > 0) {
      celdaPrecio.setValue(r.precio).setNote(`Fuente: ${r.fuente}`);
      if (cab.divisa) hoja.getRange(fila, cab.divisa).setValue(r.divisa);
      if (cab.fecha) hoja.getRange(fila, cab.fecha).setValue(hoy);
      correctos++;
    } else {
      celdaPrecio.setNote(`Sin actualizar el ${hoy}: ${r.error}. Se conserva el valor anterior.`);
      fallos.push(`${isin}: ${r.error}`);
    }
    Utilities.sleep(300); // sin prisa con las webs de origen
  });

  if (!cab) throw new Error('No se encuentra ninguna fila de cabecera con las columnas isin y precio_actual.');
  Logger.log(`Pestaña "${hoja.getName()}": ${encontrados} ISIN desde la fila ${PRIMERA_FILA_DATOS}.`);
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
