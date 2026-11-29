/* Configuración pública (no hay secretos: el CLIENT_ID de OAuth es público por diseño).
   Mientras CLIENT_ID o SPREADSHEET_ID estén vacíos, el panel usa datos de ejemplo. */
window.CONFIG = {
  CLIENT_ID: '206375945000-7id0fujnbeuo34b0ok1ot2b0afohn9ds.apps.googleusercontent.com',
  SPREADSHEET_ID: '1gGto31iid1WMoyV9gsY7XNAZIwReJ13kJecv5y_nE38',
  SCOPE: 'https://www.googleapis.com/auth/spreadsheets.readonly',
  // Pestaña de transacciones: se localiza por su gid (el número tras "gid=" en la URL de la hoja),
  // así no importa cómo se llame. Si lo dejas vacío se usa TAB_TRANSACCIONES.
  GID_TRANSACCIONES: 1449117719,
  TAB_TRANSACCIONES: 'Transacciones',
  // Igual para la pestaña de precios (gid de su URL); si lo dejas vacío se usa TAB_PRECIOS.
  GID_PRECIOS: 108227344,
  TAB_PRECIOS: 'Precios',
};
