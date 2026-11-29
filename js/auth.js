/* Login con Google Identity Services. El token vive solo en memoria. */
window.Auth = (function () {
  let cliente = null;
  let token = null;
  let expira = 0;
  let pendiente = null; // { resolve, reject }

  function gisListo() {
    return !!(window.google && google.accounts && google.accounts.oauth2);
  }

  function esperarGis(ms = 8000) {
    return new Promise((resolve, reject) => {
      const t0 = Date.now();
      (function poll() {
        if (gisListo()) return resolve();
        if (Date.now() - t0 > ms) return reject(new Error('No se pudo cargar Google Identity Services.'));
        setTimeout(poll, 100);
      })();
    });
  }

  function iniciar() {
    if (cliente) return;
    cliente = google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.CLIENT_ID,
      scope: CONFIG.SCOPE,
      callback: (resp) => {
        const p = pendiente; pendiente = null;
        if (!p) return;
        if (resp.error) return p.reject(new Error(resp.error_description || resp.error));
        token = resp.access_token;
        expira = Date.now() + (Number(resp.expires_in) || 3600) * 1000 - 60000;
        p.resolve(token);
      },
      error_callback: (err) => {
        const p = pendiente; pendiente = null;
        if (p) p.reject(new Error(err && err.type === 'popup_closed' ? 'Ventana de Google cerrada.' : 'Error de autenticación.'));
      },
    });
  }

  /** prompt: 'consent' la primera vez, '' para renovar en silencio. */
  async function pedirToken(prompt) {
    await esperarGis();
    iniciar();
    return new Promise((resolve, reject) => {
      pendiente = { resolve, reject };
      cliente.requestAccessToken({ prompt });
    });
  }

  return {
    conectar: () => pedirToken('consent'),
    renovar: () => pedirToken(''),
    token: () => (token && Date.now() < expira ? token : null),
    invalidar: () => { token = null; },
    conectado: () => !!token,
  };
})();
