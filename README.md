# Panel de cartera

Web estática (HTML + CSS + JS + Chart.js) que lee tus transacciones de Google Sheets (solo lectura) y muestra reparto, rentabilidad y evolución. Ver `PROYECTO_PANEL_CARTERA.md`.

## Probar con datos de ejemplo

```
python3 -m http.server 8080
```

Abre http://localhost:8080. Sin configuración usa datos de ejemplo.

## Formato de la hoja

El panel lee desde la **fila 1** y localiza las columnas por su **nombre**, no por su posición. Acepta tres formatos en la pestaña `Transacciones`:

**Común** (el que debes generar desde Trade Republic; ver `muestras/Transacciones.csv`):

| fecha_utc | instrumento | isin | divisa | operacion | cantidad | precio | importe_divisa | comision |
|---|---|---|---|---|---|---|---|---|

- `operacion`: `Compra` o `Venta`.
- `importe_divisa`: cantidad × precio. En una venta, lo cobrado.
- `isin` es opcional; si falta, la clave de la posición es `instrumento`.

**Quantfury**: la exportación tal cual (`fecha_utc, id_posicion, estado_posicion, instrumento, divisa, operacion, cantidad, precio, importe_divisa, importe_usd, pnl_realizado_divisa, pnl_realizado_usd`). Particularidades que el panel gestiona:

- `operacion` viene como `Compra (apertura|adición)` / `Venta (cierre|reducción)`.
- En las ventas, `importe_divisa` es el **coste** de lo vendido; lo cobrado es `importe_divisa + pnl_realizado_divisa`.
- Si Google Sheets estropeó `cantidad` o `precio` con la configuración regional (`1.040.763`, `13.760,00 €`), se reconstruyen a partir del importe y se avisa en pantalla. Para evitarlo, importa el CSV con la configuración regional de la hoja en "Reino Unido/EE. UU.".
- Con varias divisas, los importes se convierten a USD con el cambio implícito en `importe_usd` de la última operación de cada divisa.

**Trade Republic**: `Fecha, Producto, Ticker, Tipo, Importe operación (€), Precio (€), Comisión (€)` (`Producto` es el nombre que se muestra; también vale la cabecera antigua sin esa columna: `Fecha, Ticker (Google Finance), Tipo, …`).

- No hay columna de cantidad: se calcula como importe / precio.
- El importe no incluye la comisión: una compra cuesta importe + comisión y una venta ingresa importe − comisión.
- La divisa es EUR. La posición se identifica por el ticker (`NASDAQ:NOVA`).

**Degiro** (exportación de transacciones, pegada tal cual): `Fecha, Hora, Producto, ISIN, …, Número, Precio, Valor local, Valor EUR, …, Costes de transacción y/o externos EUR, Total EUR, ID Orden`.

- `Número` negativo es una venta. La fecha va como `dd-mm-aaaa`.
- Todo se lee en EUR (`Valor EUR`); el precio se deduce como valor / número. La comisión es `Costes de transacción` + `Comisión AutoFX`.
- Para valorar la posición hace falta su fila en `Precios` (por `isin`). La antigua exportación "Portfolio" (`Producto, Symbol/ISIN, Cantidad…`) sigue funcionando como instantánea.

**Antiguo**: `Fecha, Tipo, Activo, ISIN, Cantidad, Precio, Importe, Comisión, Moneda` (con o sin cabecera).

Se pueden mezclar Quantfury y Trade Republic en la misma pestaña si comparten cabeceras (el común es un subconjunto del de Quantfury).

Pestaña `Precios`: `isin` y/o `instrumento`, `ticker`, `precio_actual` (`=GOOGLEFINANCE(...)` o manual), `fecha_precio`. El precio va en la divisa del instrumento. Se empareja por `isin` o por `instrumento`.

El precio se entiende en la divisa de la bolsa del ticker (`NASDAQ:` → USD, `EPA:` → EUR…) o en la de una columna `divisa` si la añades. Si la posición está en otra divisa (acción de NASDAQ comprada en EUR), hace falta el cambio en la misma pestaña: una fila con ticker `CURRENCY:USDEUR` y precio `=GOOGLEFINANCE("CURRENCY:USDEUR")`. Sin esa fila la posición no se valora y el panel avisa.

## Carteras

Cada bróker va en su propia pestaña de la hoja y se declara en `PORTFOLIOS` (`js/config.js`) con su nombre y el `gid` de la pestaña (o `tab` con su nombre exacto). El selector **Cartera** de la cabecera cambia de una a otra; la elección se recuerda en el navegador. La pestaña de precios es común.

## Plantilla

El botón **Descargar plantilla** (o `template/vestio-template.xlsx`) trae las pestañas `Quantfury`, `Trade Republic` y `Degiro` con sus cabeceras, y `Precios` con las fórmulas:

- `A2`: `={"CURRENCY:USDEUR"; UNIQUE(FILTER(Quantfury!D2:D, Quantfury!D2:D<>"")); UNIQUE(FILTER('Trade Republic'!C2:C, 'Trade Republic'!C2:C<>""))}` (el cambio USD→EUR más los instrumentos de cada pestaña, sin repetir).
- `B`: ticker (por defecto igual que `A`; sobrescríbelo si el ticker de Google Finance es distinto, p. ej. `CURRENCY:BTCUSD`).
- `C`: `GOOGLEFINANCE(B2)` y, si falla o da 0, el precio de Coinbase para `CURRENCY:XXXUSD` (GOOGLEFINANCE solo conoce unas pocas cripto: BTC, ETH…; HYPE, por ejemplo, da 0). `D`: fecha de hoy cuando hay precio.

Las fórmulas están en sintaxis de Google Sheets: sube el archivo a Drive y ábrelo como hoja de Google. Se regenera con `python3 scripts/build-template.py`. Para Degiro añade sus ISIN a `Precios` si quieres valorar las posiciones abiertas.

## Conectar con tu hoja

1. Crea la hoja con las pestañas `Transacciones` y `Precios`.
2. En Google Cloud: activa Google Sheets API, crea un ID de cliente OAuth "Aplicación web" con origen `http://localhost:8080` (y el de producción), y añade tu cuenta como usuario de prueba.
3. Rellena `CLIENT_ID` y `SPREADSHEET_ID` en `js/config.js`.
4. Pulsa "Conectar con Google".

## Tests

`node --test tests/` (los cálculos están en `js/calculations.js`).
