/* Reads the spreadsheet with the Google Sheets API (read-only). */
window.Sheets = (function () {
  const BASE = () => `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(CONFIG.SPREADSHEET_ID)}`;

  async function api(path, params, retried) {
    let token = Auth.token();
    if (!token) token = await Auth.renew().catch(() => Auth.connect());
    const resp = await fetch(`${BASE()}${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (resp.status === 401 && !retried) {
      Auth.invalidate();
      return api(path, params, true);
    }
    if (!resp.ok) {
      let detail = '';
      try { detail = (await resp.json()).error.message; } catch (e) { /* no detail */ }
      const msg = {
        400: 'Petición rechazada por Google. Revisa los nombres de pestaña en config.js.',
        403: 'Sin permiso para leer la hoja. Comprueba que tu cuenta es usuario de prueba y tiene acceso a la hoja.',
        404: 'No se encuentra la hoja. Revisa SPREADSHEET_ID en config.js.',
      }[resp.status] || `Error de la API de Google (${resp.status}).`;
      const err = new Error(detail ? `${msg} (Google: ${detail})` : msg);
      err.status = resp.status;
      throw err;
    }
    return resp.json();
  }

  const quote = (title) => `'${title.replace(/'/g, "''")}'`;

  async function readRange(title) {
    const range = `${quote(title)}!A1:Z`;
    const d = await api(`/values/${encodeURIComponent(range)}`, { valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'FORMATTED_STRING' });
    return d.values || [];
  }

  /** Tab title of a portfolio: by gid if it has one, otherwise by name. */
  function titleOf(tabs, portfolio) {
    const list = tabs.map(x => x.title).join(', ');
    if (portfolio.gid != null && portfolio.gid !== '') {
      const t = tabs.find(x => x.sheetId === Number(portfolio.gid));
      if (!t) throw new Error(`La cartera "${portfolio.name}" apunta al gid ${portfolio.gid}, que no existe. Pestañas de la hoja: ${list}.`);
      return t.title;
    }
    const name = portfolio.tab || portfolio.name;
    const t = tabs.find(x => x.title === name);
    if (!t) throw new Error(`No existe la pestaña "${name}" de la cartera "${portfolio.name}". Pestañas de la hoja: ${list}. Corrige "tab" o pon su gid en config.js.`);
    return t.title;
  }

  /** Returns { transactions: rows[], prices: rows[], watchlist: rows[], warnings: string[] }. Without a prices tab it carries on. */
  async function read(portfolio) {
    const warnings = [];
    const meta = await api('', { fields: 'sheets.properties(sheetId,title)' });
    const tabs = (meta.sheets || []).map(s => s.properties);
    const transactions = await readRange(titleOf(tabs, portfolio));
    let prices = [];
    const hasGid = CONFIG.PRICES_GID != null && CONFIG.PRICES_GID !== '';
    const pricesTab = tabs.find(x => (hasGid ? x.sheetId === Number(CONFIG.PRICES_GID) : x.title === CONFIG.PRICES_TAB));
    if (pricesTab) prices = await readRange(pricesTab.title);
    else warnings.push(`No se encuentra la pestaña de precios (${hasGid ? 'gid ' + CONFIG.PRICES_GID : '"' + CONFIG.PRICES_TAB + '"'}): se muestran las posiciones sin valoración. Pestañas de la hoja: ${tabs.map(x => x.title).join(', ')}.`);
    const watchTab = tabs.find(x => x.title === CONFIG.WATCHLIST_TAB);
    const watchlist = watchTab ? await readRange(watchTab.title) : [];
    return { transactions, prices, watchlist, warnings };
  }

  return { read };
})();
