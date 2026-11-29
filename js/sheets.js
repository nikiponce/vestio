/* Lectura de la hoja con Google Sheets API (values.batchGet, solo lectura). */
window.Sheets = (function () {
  async function pedir(reintento) {
    let token = Auth.token();
    if (!token) token = await Auth.renovar().catch(() => Auth.conectar());
    const q = new URLSearchParams();
    q.append('ranges', CONFIG.RANGO_TRANSACCIONES);
    q.append('ranges', CONFIG.RANGO_PRECIOS);
    q.set('valueRenderOption', 'UNFORMATTED_VALUE');
    q.set('dateTimeRenderOption', 'FORMATTED_STRING');
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(CONFIG.SPREADSHEET_ID)}/values:batchGet?${q}`;
    const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (resp.status === 401 && !reintento) {
      Auth.invalidar();
      return pedir(true);
    }
    if (!resp.ok) {
      const msg = {
        400: 'No se encuentran las pestañas "Transacciones" y/o "Precios" (revisa los nombres).',
        403: 'Sin permiso para leer la hoja. Comprueba que tu cuenta es usuario de prueba y tiene acceso.',
        404: 'No se encuentra la hoja. Revisa SPREADSHEET_ID en config.js.',
      }[resp.status] || `Error de la API de Google (${resp.status}).`;
      throw new Error(msg);
    }
    return resp.json();
  }

  /** Devuelve { transacciones: filas[], precios: filas[] } */
  async function leer() {
    const data = await pedir(false);
    const [tr, pr] = data.valueRanges || [];
    return { transacciones: (tr && tr.values) || [], precios: (pr && pr.values) || [] };
  }

  return { leer };
})();
