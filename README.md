# Panel de cartera

Web estática (HTML + CSS + JS + Chart.js) que lee tus transacciones de Google Sheets (solo lectura) y muestra reparto, rentabilidad y evolución. Ver `PROYECTO_PANEL_CARTERA.md`.

## Probar con datos de ejemplo

```
python3 -m http.server 8080
```

Abre http://localhost:8080. Sin configuración usa datos de ejemplo.

## Conectar con tu hoja

1. Crea la hoja con las pestañas `Transacciones` (A:I = Fecha, Tipo, Activo, ISIN, Cantidad, Precio, Importe, Comisión, Moneda) y `Precios` (A:D = ISIN, Ticker, Precio actual, Fecha precio). Fila 1 = cabeceras.
2. En Google Cloud: activa Google Sheets API, crea un ID de cliente OAuth "Aplicación web" con origen `http://localhost:8080` (y el de producción), y añade tu cuenta como usuario de prueba.
3. Rellena `CLIENT_ID` y `SPREADSHEET_ID` en `js/config.js`.
4. Pulsa "Conectar con Google".

## Tests

`node --test tests/` (los cálculos están en `js/calculos.js`).
