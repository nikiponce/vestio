/* Public configuration (no secrets: the OAuth CLIENT_ID is public by design).
   While CLIENT_ID or SPREADSHEET_ID are empty, the dashboard uses sample data. */
window.CONFIG = {
  CLIENT_ID: '206375945000-7id0fujnbeuo34b0ok1ot2b0afohn9ds.apps.googleusercontent.com',
  SPREADSHEET_ID: '1gGto31iid1WMoyV9gsY7XNAZIwReJ13kJecv5y_nE38',
  SCOPE: 'https://www.googleapis.com/auth/spreadsheets.readonly',
  // Portfolios: one sheet tab per broker. Each is located by its gid (the number after "gid=" in the URL when
  // the tab is open) or, if omitted, by the exact tab name (`tab`).
  PORTFOLIOS: [
    { name: 'Quantfury', tab: 'Quantfury' },
    { name: 'Trade Republic', tab: 'Trade Republic' },
    { name: 'Degiro', tab: 'Degiro' },
  ],
  // Prices tab, shared by all portfolios (gid from its URL; if empty, PRICES_TAB is used).
  PRICES_GID: 108227344,
  PRICES_TAB: 'Precios',
  // Watchlist tab (TradingView export format: ###GROUP,EXCHANGE:TICKER,...). If it does not exist, the section stays hidden.
  WATCHLIST_TAB: 'Lista de seguimiento',
};
