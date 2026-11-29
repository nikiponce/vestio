/* Datos de ejemplo con el mismo formato que la hoja de Google.
   Transacciones: [Fecha, Tipo, Activo, ISIN, Cantidad, Precio, Importe, Comisión, Moneda]
   Precios:       [ISIN, Ticker, Precio actual, Fecha precio] */
window.DATOS_EJEMPLO = {
  transacciones: [
    ['2025-01-15', 'Compra', 'iShares Core MSCI World', 'IE00B4L5Y983', 5, 80.20, 401.00, 1, 'EUR'],
    ['2025-02-14', 'Compra', 'iShares Core MSCI World', 'IE00B4L5Y983', 4, 82.41, 329.64, 1, 'EUR'],
    ['2025-03-14', 'Compra', 'Vanguard FTSE All-World', 'IE00BK5BQT80', 6, 115.30, 691.80, 1, 'EUR'],
    ['2025-04-10', 'Compra', 'iShares Core MSCI EM IMI', 'IE00BKM4GZ66', 20, 29.10, 582.00, 1, 'EUR'],
    ['2025-05-12', 'Compra', 'iShares Core MSCI World', 'IE00B4L5Y983', 3.5, 85.00, 297.50, 1, 'EUR'],
    ['2025-06-16', 'Compra', 'Xtrackers MSCI Europe', 'LU0274209237', 8, 72.50, 580.00, 1, 'EUR'],
    ['2025-07-14', 'Venta', 'iShares Core MSCI EM IMI', 'IE00BKM4GZ66', 8, 31.20, 249.60, 1, 'EUR'],
    ['2025-08-18', 'Compra', 'Vanguard FTSE All-World', 'IE00BK5BQT80', 4, 119.80, 479.20, 1, 'EUR'],
    ['2025-09-15', 'Venta', 'Xtrackers MSCI Europe', 'LU0274209237', 8, 76.90, 615.20, 1, 'EUR'],
    ['2025-10-13', 'Compra', 'iShares Core MSCI World', 'IE00B4L5Y983', 5, 88.30, 441.50, 1, 'EUR'],
    ['2025-11-10', 'Compra', 'iShares Core MSCI EM IMI', 'IE00BKM4GZ66', 10, 30.40, 304.00, 1, 'EUR'],
    ['2026-01-12', 'Compra', 'Vanguard FTSE All-World', 'IE00BK5BQT80', 5, 124.10, 620.50, 1, 'EUR'],
    ['2026-02-16', 'Compra', 'iShares Core MSCI World', 'IE00B4L5Y983', 6, 91.00, 546.00, 1, 'EUR'],
  ],
  precios: [
    ['IE00B4L5Y983', 'EUNL', 93.40, '2026-03-20'],
    ['IE00BK5BQT80', 'VWCE', 127.60, '2026-03-20'],
    ['IE00BKM4GZ66', 'IS3N', 32.15, '2026-03-20'],
    ['LU0274209237', 'XMEU', 78.00, '2026-03-20'],
  ],
};
