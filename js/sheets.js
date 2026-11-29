/* Lectura de la hoja con Google Sheets API (solo lectura). */
window.Sheets = (function () {
  const BASE = () => `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(CONFIG.SPREADSHEET_ID)}`;

  async function api(ruta, params, reintento) {
    let token = Auth.token();
    if (!token) token = await Auth.renovar().catch(() => Auth.conectar());
    const resp = await fetch(`${BASE()}${ruta}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (resp.status === 401 && !reintento) {
      Auth.invalidar();
      return api(ruta, params, true);
    }
    if (!resp.ok) {
      let detalle = '';
      try { detalle = (await resp.json()).error.message; } catch (e) { /* sin detalle */ }
      const msg = {
        400: 'Petición rechazada por Google. Revisa los nombres de pestaña en config.js.',
        403: 'Sin permiso para leer la hoja. Comprueba que tu cuenta es usuario de prueba y tiene acceso a la hoja.',
        404: 'No se encuentra la hoja. Revisa SPREADSHEET_ID en config.js.',
      }[resp.status] || `Error de la API de Google (${resp.status}).`;
      const err = new Error(detalle ? `${msg} (Google: ${detalle})` : msg);
      err.status = resp.status;
      throw err;
    }
    return resp.json();
  }

  const comillas = (titulo) => `'${titulo.replace(/'/g, "''")}'`;

  async function leerRango(titulo) {
    const rango = `${comillas(titulo)}!A1:Z`;
    const d = await api(`/values/${encodeURIComponent(rango)}`, { valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'FORMATTED_STRING' });
    return d.values || [];
  }

  /** Título de la pestaña de transacciones: por gid si está configurado, si no por nombre. */
  function tituloTransacciones(pestanas) {
    if (CONFIG.GID_TRANSACCIONES != null && CONFIG.GID_TRANSACCIONES !== '') {
      const p = pestanas.find(x => x.sheetId === Number(CONFIG.GID_TRANSACCIONES));
      if (!p) throw new Error(`No hay ninguna pestaña con gid ${CONFIG.GID_TRANSACCIONES}. Pestañas de la hoja: ${pestanas.map(x => x.title).join(', ')}.`);
      return p.title;
    }
    const p = pestanas.find(x => x.title === CONFIG.TAB_TRANSACCIONES);
    if (!p) throw new Error(`No existe la pestaña "${CONFIG.TAB_TRANSACCIONES}". Pestañas de la hoja: ${pestanas.map(x => x.title).join(', ')}.`);
    return p.title;
  }

  /** Devuelve { transacciones: filas[], precios: filas[], avisos: string[] }. Sin pestaña de precios se sigue adelante. */
  async function leer() {
    const avisos = [];
    const meta = await api('', { fields: 'sheets.properties(sheetId,title)' });
    const pestanas = (meta.sheets || []).map(s => s.properties);
    const transacciones = await leerRango(tituloTransacciones(pestanas));
    let precios = [];
    const hayGid = CONFIG.GID_PRECIOS != null && CONFIG.GID_PRECIOS !== '';
    const pPrecios = pestanas.find(x => (hayGid ? x.sheetId === Number(CONFIG.GID_PRECIOS) : x.title === CONFIG.TAB_PRECIOS));
    if (pPrecios) precios = await leerRango(pPrecios.title);
    else avisos.push(`No se encuentra la pestaña de precios (${hayGid ? 'gid ' + CONFIG.GID_PRECIOS : '"' + CONFIG.TAB_PRECIOS + '"'}): se muestran las posiciones sin valoración. Pestañas de la hoja: ${pestanas.map(x => x.title).join(', ')}.`);
    return { transacciones, precios, avisos };
  }

  return { leer };
})();
