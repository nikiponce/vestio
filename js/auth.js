/* Google Identity Services login. The token lives in memory only. */
window.Auth = (function () {
  let client = null;
  let token = null;
  let expiresAt = 0;
  let pending = null; // { resolve, reject }

  function gisReady() {
    return !!(window.google && google.accounts && google.accounts.oauth2);
  }

  function waitForGis(ms = 8000) {
    return new Promise((resolve, reject) => {
      const t0 = Date.now();
      (function poll() {
        if (gisReady()) return resolve();
        if (Date.now() - t0 > ms) return reject(new Error('No se pudo cargar Google Identity Services.'));
        setTimeout(poll, 100);
      })();
    });
  }

  function init() {
    if (client) return;
    client = google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.CLIENT_ID,
      scope: CONFIG.SCOPE,
      callback: (resp) => {
        const p = pending; pending = null;
        if (!p) return;
        if (resp.error) return p.reject(new Error(resp.error_description || resp.error));
        token = resp.access_token;
        expiresAt = Date.now() + (Number(resp.expires_in) || 3600) * 1000 - 60000;
        p.resolve(token);
      },
      error_callback: (err) => {
        const p = pending; pending = null;
        if (p) p.reject(new Error(err && err.type === 'popup_closed' ? 'Ventana de Google cerrada.' : 'Error de autenticación.'));
      },
    });
  }

  /** prompt: 'consent' the first time, '' to renew silently. */
  async function requestToken(prompt) {
    await waitForGis();
    init();
    return new Promise((resolve, reject) => {
      pending = { resolve, reject };
      client.requestAccessToken({ prompt });
    });
  }

  return {
    connect: () => requestToken('consent'),
    renew: () => requestToken(''),
    token: () => (token && Date.now() < expiresAt ? token : null),
    invalidate: () => { token = null; },
    connected: () => !!token,
  };
})();
