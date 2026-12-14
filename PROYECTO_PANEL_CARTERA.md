# Panel de seguimiento de cartera (Trade Republic + Google Sheets)

Web propia en HTML, CSS y JS que lee las transacciones desde una hoja de Google Drive mediante Google Sheets API con OAuth (solo lectura) y muestra gráficos y porcentajes de la cartera.

---

## 1. Objetivo

- Ver el reparto de la cartera en %.
- Ver rentabilidad por posición y total.
- Ver la evolución del capital invertido en el tiempo.
- Consultar y filtrar las transacciones (compras/ventas).
- Actualizar datos solo pegando el CSV nuevo en la hoja.

## 2. Arquitectura

```
Trade Republic (CSV)  ->  Google Sheets (hoja "Transacciones" + "Precios")
                                   |
                         Google Sheets API (OAuth, solo lectura)
                                   |
                     Web estática (HTML + CSS + JS + Chart.js)
                                   |
                     Alojada en GitHub Pages / Netlify / local
```

- **Sin backend**: todo corre en el navegador.
- **Autenticación**: Google Identity Services (token de acceso en memoria, nunca se guarda en código).
- **Permiso**: scope `https://www.googleapis.com/auth/spreadsheets.readonly`.
- **Gráficos**: Chart.js (CDN).

## 3. Estructura de la hoja de Google

### Pestaña `Transacciones` (fila 1 = cabeceras)

| Col | Nombre   | Ejemplo            | Notas                                     |
| --- | -------- | ------------------ | ----------------------------------------- |
| A   | Fecha    | 2026-03-14         | Formato ISO `AAAA-MM-DD`                  |
| B   | Tipo     | Compra / Venta     | Solo estos dos valores                    |
| C   | Activo   | iShares MSCI World | Nombre legible                            |
| D   | ISIN     | IE00B4L5Y983       | Clave para agrupar posiciones             |
| E   | Cantidad | 3.5                | Siempre positiva (el signo lo da el Tipo) |
| F   | Precio   | 82.41              | Precio por unidad                         |
| G   | Importe  | 288.44             | Cantidad x Precio                         |
| H   | Comisión | 1.00               | 0 si no hay                               |
| I   | Moneda   | EUR                |                                           |

### Pestaña `Precios` (precio actual de mercado)

| Col | Nombre        | Ejemplo                      | Notas                           |
| --- | ------------- | ---------------------------- | ------------------------------- |
| A   | ISIN          | IE00B4L5Y983                 |                                 |
| B   | Ticker        | EUNL                         | Para `GOOGLEFINANCE`            |
| C   | Precio actual | `=GOOGLEFINANCE("EPA:EUNL")` | Si no lo reconoce, poner a mano |
| D   | Fecha precio  | `=TODAY()`                   | Opcional                        |

> `GOOGLEFINANCE` no reconoce todos los ISIN/ETFs europeos. Los que fallen se rellenan manualmente.

## 4. Lógica de cálculo (en JS)

Por cada ISIN, recorriendo transacciones ordenadas por fecha:

- **Cantidad actual** = suma compras - suma ventas.
- **Coste medio** (método de coste medio ponderado):
  - En compra: `coste_total += importe + comisión`; `cantidad += q`.
  - En venta: `coste_total -= coste_medio * q`; `cantidad -= q`; se acumula `resultado_realizado += importe - comisión - coste_medio * q`.
- **Valor actual** = cantidad actual x precio actual.
- **Rentabilidad latente** = valor actual - coste total (y en %).
- **% sobre cartera** = valor actual de la posición / valor total.
- **Capital invertido en el tiempo** = acumulado diario de (compras - coste de lo vendido).

> Nota fiscal: en España las ventas se computan por el método FIFO, no coste medio. Este panel es de **seguimiento**, no sirve para la declaración de la renta. Si más adelante se quiere, se puede añadir un modo FIFO.

## 5. Paneles de la web

1. **Resumen**: valor total, capital invertido, rentabilidad total (€ y %), resultado realizado.
2. **Reparto** (gráfico de anillo): % por activo.
3. **Rentabilidad por posición** (barras): % y € por activo.
4. **Evolución** (líneas): capital invertido acumulado en el tiempo.
5. **Tabla de transacciones**: ordenable, filtro por activo, tipo y rango de fechas.
6. **Tabla de posiciones**: cantidad, coste medio, precio actual, valor, % cartera, rentabilidad.

## 6. Fases del proyecto

### Fase 0 - Preparación de datos

- [ ] Descargar el CSV/historial de Trade Republic.
- [ ] Crear la hoja de Google con las pestañas `Transacciones` y `Precios`.
- [ ] Normalizar el CSV a las columnas de la sección 3 (fechas ISO, Tipo Compra/Venta, decimales con punto).
- [ ] Rellenar `Precios` con ISIN y ticker.

### Fase 1 - Interfaz con datos de ejemplo

- [ ] Estructura HTML y estilos CSS (responsive, modo claro/oscuro opcional).
- [ ] Módulo `datos.js` con transacciones de ejemplo.
- [ ] Módulo `calculos.js` (posiciones, coste medio, % cartera, rentabilidad).
- [ ] Gráficos con Chart.js: anillo, barras, líneas.
- [ ] Tablas con filtros y ordenación.
- [ ] Pruebas de los cálculos con casos conocidos (compra, compra parcial, venta parcial, venta total).

### Fase 2 - Proyecto en Google Cloud

- [ ] Crear proyecto en Google Cloud Console.
- [ ] Activar **Google Sheets API**.
- [ ] Configurar la **pantalla de consentimiento OAuth** (tipo Externo, modo "Testing", añadir tu cuenta como usuario de prueba).
- [ ] Crear **ID de cliente OAuth** tipo "Aplicación web".
- [ ] Añadir como orígenes autorizados: `http://localhost:8080` y la URL final de producción.

### Fase 3 - Conexión a Google Sheets

- [ ] Módulo `auth.js`: login con Google Identity Services (`initTokenClient`), scope de solo lectura.
- [ ] Módulo `sheets.js`: leer `Transacciones!A2:I` y `Precios!A2:D` con `values.get`.
- [ ] Convertir filas a objetos (parseo de fechas y números, validación de columnas).
- [ ] Botón "Conectar con Google" y botón "Actualizar datos".
- [ ] Gestión de errores: token caducado, hoja vacía, columnas incorrectas, ISIN sin precio.

### Fase 4 - Integración y pulido

- [ ] Sustituir datos de ejemplo por datos reales.
- [ ] Indicador de "última actualización".
- [ ] Manejo de filas inválidas (aviso en pantalla, no romper el panel).
- [ ] Formato de moneda y porcentajes (locale `es-ES`).
- [ ] Revisión de accesibilidad y vista móvil.

### Fase 5 - Despliegue

- [ ] Alojar en GitHub Pages o Netlify (HTTPS).
- [ ] Añadir la URL de producción a los orígenes autorizados de OAuth.
- [ ] Probar el flujo completo en producción.

### Fase 6 - Mejoras opcionales

- [ ] Modo FIFO para ventas.
- [ ] Dividendos (nueva pestaña `Dividendos`) y gráfico de ingresos pasivos.
- [ ] Reparto por región/sector/tipo de activo (pestaña de metadatos).
- [ ] Comparativa contra un índice de referencia.
- [ ] Automatizar la normalización del CSV (script o Apps Script al pegarlo).
- [ ] Exportar informe a PDF/CSV.

## 7. Estructura de archivos propuesta

```
panel-cartera/
├── index.html
├── css/
│   └── estilos.css
├── js/
│   ├── config.js        # CLIENT_ID, SPREADSHEET_ID (sin secretos)
│   ├── auth.js          # login Google Identity Services
│   ├── sheets.js        # lectura de la API
│   ├── calculos.js      # posiciones, coste medio, rentabilidad
│   ├── graficos.js      # Chart.js
│   ├── tablas.js        # tablas y filtros
│   └── app.js           # orquestación
└── README.md
```

## 8. Seguridad y privacidad

- Scope **solo lectura**; la web no puede modificar la hoja.
- El `CLIENT_ID` de OAuth es público por diseño; **no hay client secret** en este flujo.
- El token vive solo en memoria; al cerrar la pestaña se pierde.
- Mantener la app en modo "Testing" con tu cuenta como único usuario evita tener que verificar la app con Google.
- No subir el CSV ni capturas con datos reales a repositorios públicos.
- Restringir en Google Cloud los orígenes JS autorizados solo a tus URLs.
- Si el repositorio es público, el `SPREADSHEET_ID` es visible, pero sin tu login nadie puede leer la hoja.

## 9. Riesgos y puntos a vigilar

| Riesgo                                   | Mitigación                                             |
| ---------------------------------------- | ------------------------------------------------------ |
| `GOOGLEFINANCE` no reconoce algunos ETFs | Precio manual en la pestaña `Precios`                  |
| Formato del CSV de TR cambia             | Mantener un paso de normalización separado             |
| Decimales con coma vs. punto             | Normalizar en la hoja; parseo defensivo en JS          |
| Token OAuth caduca (~1 h)                | Botón de reconexión, reintento silencioso              |
| Cálculo no válido para fiscalidad        | Aviso en la web; usar herramienta específica para IRPF |

## 10. Siguiente paso inmediato

Empezar por la **Fase 1**: montar la web con datos de ejemplo y los cálculos validados, antes de tocar Google Cloud.

## 11. Calculadora de rentabilidad de una posición

crear una calculadora independiente para validar los cálculos de coste medio y rentabilidad de una posición concreta, con inputs de precio de compra precio venta y rentabilidad

**Estado:** hecha en dos partes. (1) Tarjeta «Rentabilidad de una posición» en el panel (`js/profitability.js`), rellenada desde las posiciones. (2) Página independiente `calculadora.html`: un solo archivo sin dependencias, con importe invertido y precio medio de compra, precio de venta, comisiones, impuestos estimados por tramos del ahorro (con tipo manual opcional), modo bidireccional precio de venta ↔ rentabilidad objetivo y persistencia en `localStorage`. Tests de su lógica en `tests/calculadora.test.js`.
