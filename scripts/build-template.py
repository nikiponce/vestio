#!/usr/bin/env python3
"""Builds template/vestio-template.xlsx: the four tabs the dashboard reads (no third-party libraries).

Tabs: Quantfury, Trade Republic, Degiro (headers only) and Precios (formulas). The header names are the
sheet's own Spanish names, which the dashboard matches against, so they must not be translated.
The formulas use Google Sheets syntax: upload the file to Drive and open it as a Google Sheet.
"""
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

OUT = Path(__file__).resolve().parent.parent / 'template' / 'vestio-template.xlsx'
PRICE_ROWS = 200  # rows with price formulas (2..201)

QUANTFURY = ['fecha_utc', 'id_posicion', 'estado_posicion', 'instrumento', 'divisa', 'operacion', 'cantidad', 'precio',
             'importe_divisa', 'importe_usd', 'pnl_realizado_divisa', 'pnl_realizado_usd']
TRADE_REPUBLIC = ['Fecha', 'Producto', 'Ticker', 'Tipo', 'Importe operación (€)', 'Precio (€)', 'Comisión (€)']
DEGIRO = ['Fecha', 'Hora', 'Producto', 'ISIN', 'Bolsa de referencia', 'Centro de ejecución', 'Número', 'Precio', '',
          'Valor local', '', 'Valor EUR', 'Tipo de cambio', 'Comisión AutoFX',
          'Costes de transacción y/o externos EUR', 'Total EUR', 'ID Orden']
PRICES_HEADER = ['instrumento', 'ticker', 'precio_actual', 'fecha_precio']

# Column A: every instrument seen in Quantfury (D) and Trade Republic (C), plus the USD->EUR rate row.
INSTRUMENTS = ('={"CURRENCY:USDEUR";'
               'UNIQUE(FILTER(Quantfury!D2:D, Quantfury!D2:D<>""));'
               'UNIQUE(FILTER(\'Trade Republic\'!C2:C, \'Trade Republic\'!C2:C<>""))}')

HEADER_STYLE, DATE_STYLE = 1, 2


def col(i):
    return chr(ord('A') + i)


def cell(ref, value=None, formula=None, style=0):
    s = f' s="{style}"' if style else ''
    if formula is not None:
        return f'<c r="{ref}"{s}><f>{escape(formula.lstrip("="))}</f></c>'
    return f'<c r="{ref}" t="inlineStr"{s}><is><t>{escape(value)}</t></is></c>'


def sheet(rows, widths):
    cols = ''.join(f'<col min="{i + 1}" max="{i + 1}" width="{w}" customWidth="1"/>' for i, w in enumerate(widths))
    body = ''.join(f'<row r="{n}">{"".join(cs)}</row>' for n, cs in rows)
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
            f'<cols>{cols}</cols><sheetData>{body}</sheetData></worksheet>')


def header_sheet(headers):
    cells = [cell(f'{col(i)}1', h, style=HEADER_STYLE) for i, h in enumerate(headers) if h]
    return sheet([(1, cells)], [22] * len(headers))


def price_formula(n):
    """GOOGLEFINANCE only knows a few cryptos (BTC, ETH...): if it fails or returns 0 for CURRENCY:XXXUSD, ask Coinbase."""
    coinbase = (f'IFERROR(VALUE(REGEXEXTRACT(JOIN(",",IMPORTDATA("https://api.coinbase.com/v2/prices/"'
                f'&REGEXEXTRACT(B{n},"^CURRENCY:(.+)USD$")&"-USD/spot")),"""amount"":""([0-9.]+)""")),"")')
    return f'=IF(B{n}="","",LET(g,IFERROR(GOOGLEFINANCE(B{n}),0),IF(N(g)>0,g,{coinbase})))'


def prices_sheet():
    rows = [(1, [cell(f'{col(i)}1', h, style=HEADER_STYLE) for i, h in enumerate(PRICES_HEADER)])]
    for n in range(2, PRICE_ROWS + 2):
        cells = []
        if n == 2:
            cells.append(cell('A2', formula=INSTRUMENTS))
        cells.append(cell(f'B{n}', formula=f'=IF(A{n}="","",A{n})'))
        cells.append(cell(f'C{n}', formula=price_formula(n)))
        cells.append(cell(f'D{n}', formula=f'=IF(C{n}="","",TODAY())', style=DATE_STYLE))
        rows.append((n, cells))
    return sheet(rows, [26, 26, 16, 16])


TABS = [('Quantfury', header_sheet(QUANTFURY)), ('Trade Republic', header_sheet(TRADE_REPUBLIC)),
        ('Degiro', header_sheet(DEGIRO)), ('Precios', prices_sheet())]

STYLES = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
          '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
          '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
          '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
          '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
          '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
          '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
          '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
          '</styleSheet>')

NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
files = {
    '[Content_Types].xml': ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        + ''.join(f'<Override PartName="/xl/worksheets/sheet{i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' for i in range(len(TABS)))
        + '</Types>'),
    '_rels/.rels': ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        f'<Relationship Id="rId1" Type="{NS_REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        f'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="{NS_REL}"><sheets>'
        + ''.join(f'<sheet name="{escape(name)}" sheetId="{i + 1}" r:id="rId{i + 1}"/>' for i, (name, _) in enumerate(TABS))
        + '</sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + ''.join(f'<Relationship Id="rId{i + 1}" Type="{NS_REL}/worksheet" Target="worksheets/sheet{i + 1}.xml"/>' for i in range(len(TABS)))
        + f'<Relationship Id="rId{len(TABS) + 1}" Type="{NS_REL}/styles" Target="styles.xml"/></Relationships>'),
    'xl/styles.xml': STYLES,
}
for i, (_, xml) in enumerate(TABS):
    files[f'xl/worksheets/sheet{i + 1}.xml'] = xml

OUT.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as z:
    for name, content in files.items():
        z.writestr(name, content)
print('written', OUT)
