/* Sample data in the sheet's common format (headers in row 1; header names are the sheet's own Spanish names).
   Transactions: fecha_utc, instrumento, isin, divisa, operacion, cantidad, precio, importe_divisa, comision
   Prices:       isin, ticker, precio_actual, fecha_precio */
window.SAMPLE_DATA = {
  transactions: [
    ['fecha_utc', 'instrumento', 'isin', 'divisa', 'operacion', 'cantidad', 'precio', 'importe_divisa', 'comision'],
    ['2025-01-15', 'iShares Core MSCI World', 'IE00B4L5Y983', 'EUR', 'Compra', 5, 80.20, 401.00, 1],
    ['2025-02-14', 'iShares Core MSCI World', 'IE00B4L5Y983', 'EUR', 'Compra', 4, 82.41, 329.64, 1],
    ['2025-03-14', 'Vanguard FTSE All-World', 'IE00BK5BQT80', 'EUR', 'Compra', 6, 115.30, 691.80, 1],
    ['2025-04-10', 'iShares Core MSCI EM IMI', 'IE00BKM4GZ66', 'EUR', 'Compra', 20, 29.10, 582.00, 1],
    ['2025-05-12', 'iShares Core MSCI World', 'IE00B4L5Y983', 'EUR', 'Compra', 3.5, 85.00, 297.50, 1],
    ['2025-06-16', 'Xtrackers MSCI Europe', 'LU0274209237', 'EUR', 'Compra', 8, 72.50, 580.00, 1],
    ['2025-07-14', 'iShares Core MSCI EM IMI', 'IE00BKM4GZ66', 'EUR', 'Venta', 8, 31.20, 249.60, 1],
    ['2025-08-18', 'Vanguard FTSE All-World', 'IE00BK5BQT80', 'EUR', 'Compra', 4, 119.80, 479.20, 1],
    ['2025-09-15', 'Xtrackers MSCI Europe', 'LU0274209237', 'EUR', 'Venta', 8, 76.90, 615.20, 1],
    ['2025-10-13', 'iShares Core MSCI World', 'IE00B4L5Y983', 'EUR', 'Compra', 5, 88.30, 441.50, 1],
    ['2025-11-10', 'iShares Core MSCI EM IMI', 'IE00BKM4GZ66', 'EUR', 'Compra', 10, 30.40, 304.00, 1],
    ['2026-01-12', 'Vanguard FTSE All-World', 'IE00BK5BQT80', 'EUR', 'Compra', 5, 124.10, 620.50, 1],
    ['2026-02-16', 'iShares Core MSCI World', 'IE00B4L5Y983', 'EUR', 'Compra', 6, 91.00, 546.00, 1],
  ],
  prices: [
    ['isin', 'ticker', 'precio_actual', 'fecha_precio'],
    ['IE00B4L5Y983', 'EUNL', 93.40, '2026-03-20'],
    ['IE00BK5BQT80', 'VWCE', 127.60, '2026-03-20'],
    ['IE00BKM4GZ66', 'IS3N', 32.15, '2026-03-20'],
    ['LU0274209237', 'XMEU', 78.00, '2026-03-20'],
  ],
  // Watchlist in TradingView's export format. Used when the sheet has no watchlist tab (or it is empty).
  watchlist: [['###ACCIONES,NASDAQ:AAPL,NASDAQ:MSFT,BME:ITX,###ÍNDICES,TVC:SPX,BME:IBC,###CRIPTO,BINANCE:BTCUSDT,BINANCE:ETHUSDT']],
};
