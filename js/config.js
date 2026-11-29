/* Configuración pública (no hay secretos: el CLIENT_ID de OAuth es público por diseño).
   Mientras CLIENT_ID o SPREADSHEET_ID estén vacíos, el panel usa datos de ejemplo. */
window.CONFIG = {
  CLIENT_ID: '',        // p. ej. '1234567890-abc.apps.googleusercontent.com'
  SPREADSHEET_ID: '',   // el id que aparece en la URL de tu hoja
  SCOPE: 'https://www.googleapis.com/auth/spreadsheets.readonly',
  // Se lee desde la fila 1: las cabeceras identifican el formato (común, Quantfury o antiguo)
  RANGO_TRANSACCIONES: 'Transacciones!A1:Z',
  RANGO_PRECIOS: 'Precios!A1:Z',
};
