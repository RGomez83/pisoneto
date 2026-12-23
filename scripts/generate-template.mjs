import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { SORTED_CCAA_ENTRIES } from '../src/data/taxes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_PATH = path.join(ROOT, 'templates', 'PisoNeto-Analisis-Inversion-Inmobiliaria-ES.xlsx');

function xmlEscape(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(colIdx) {
  let n = colIdx + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function cellRef(row1Based, col0Based) {
  return `${colLetter(col0Based)}${row1Based}`;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZip(entries) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const compBuf = zlib.deflateRawSync(rawBuf);
    const crc = crc32(rawBuf);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x5821, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compBuf.length, 18);
    local.writeUInt32LE(rawBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localChunks.push(local, nameBuf, compBuf);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x5821, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compBuf.length, 20);
    central.writeUInt32LE(rawBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralChunks.push(central, nameBuf);

    offset += local.length + nameBuf.length + compBuf.length;
  }

  const centralSize = centralChunks.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, ...centralChunks, eocd]);
}

// Style indices (0..21):
// 0: default text
// 1: title banner (bold 13pt white on navy #1E3A8A)
// 2: subtitle italic
// 3: section header (bold slate on #E2E8F0)
// 4: table header (bold white on #0F172A)
// 5: input text (blue #1D4ED8 on #EFF6FF, thin border)
// 6: input EUR (#,##0.00 €, blue on #EFF6FF)
// 7: input percent (0.0%, blue on #EFF6FF)
// 8: input integer (#,##0, blue on #EFF6FF)
// 9: formula text (thin border)
// 10: formula EUR (#,##0.00 €, thin border)
// 11: formula percent (0.0%, thin border)
// 12: formula integer (#,##0, thin border)
// 13: formula decimal (0.0, thin border)
// 14: KPI label (bold on #EDF2F9, thin border)
// 15: KPI EUR (bold 12pt emerald #047857 on #D1FAE5, thin border)
// 16: KPI percent (bold 12pt navy #1E3A8A on #E0E7FF, thin border)
// 17: KPI amber text (bold 11pt amber #B45309 on #FEF3C7, thin border)
// 18: total row text (bold, top medium + bottom double border, #F8FAFC)
// 19: total row EUR
// 20: total row percent
// 21: total row integer

function buildStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="4">
    <numFmt numFmtId="164" formatCode="#,##0.00 &quot;€&quot;;(#,##0.00 &quot;€&quot;);&quot;-&quot;"/>
    <numFmt numFmtId="165" formatCode="0.0%"/>
    <numFmt numFmtId="166" formatCode="#,##0"/>
    <numFmt numFmtId="167" formatCode="0.0"/>
  </numFmts>
  <fonts count="8">
    <font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><i/><sz val="10"/><color rgb="FF475569"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><sz val="10"/><color rgb="FF1D4ED8"/><name val="Calibri"/></font>
    <font><b/><sz val="12"/><color rgb="FF047857"/><name val="Calibri"/></font>
    <font><b/><sz val="12"/><color rgb="FF1E3A8A"/><name val="Calibri"/></font>
  </fonts>
  <fills count="9">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD1FAE5"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE0E7FF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border/>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="medium"><color rgb="FF0F172A"/></top>
      <bottom style="double"><color rgb="FF0F172A"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="22">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="4" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="5" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="5" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="165" fontId="5" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="166" fontId="5" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="6" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="165" fontId="7" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="3" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="3" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
    <xf numFmtId="165" fontId="3" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
    <xf numFmtId="166" fontId="3" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

class SheetBuilder {
  constructor(name, colWidths, freezeRow = 0, active = false) {
    this.name = name;
    this.colWidths = colWidths;
    this.freezeRow = freezeRow;
    this.active = active;
    this.rows = new Map();
    this.merges = [];
    this.validations = [];
  }

  addListValidation(sqref, formula1) {
    this.validations.push({ sqref, formula1 });
  }

  set(row1, col0, value, style = 0) {
    if (!this.rows.has(row1)) this.rows.set(row1, new Map());
    this.rows.get(row1).set(col0, { value, style, isFormula: false });
  }

  formula(row1, col0, expr, style = 10) {
    if (!this.rows.has(row1)) this.rows.set(row1, new Map());
    this.rows.get(row1).set(col0, { value: expr, style, isFormula: true });
  }

  merge(ref) {
    this.merges.push(ref);
  }

  toXml(sst) {
    const colsXml = this.colWidths
      .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
      .join('');

    const sortedRows = [...this.rows.keys()].sort((a, b) => a - b);
    const rowsXml = sortedRows
      .map((rNum) => {
        const cols = this.rows.get(rNum);
        const sortedCols = [...cols.keys()].sort((a, b) => a - b);
        const cellsXml = sortedCols
          .map((cNum) => {
            const cell = cols.get(cNum);
            const ref = cellRef(rNum, cNum);
            if (cell.isFormula) {
              return `<c r="${ref}" s="${cell.style}"><f>${xmlEscape(cell.value)}</f></c>`;
            }
            if (typeof cell.value === 'number') {
              return `<c r="${ref}" s="${cell.style}"><v>${cell.value}</v></c>`;
            }
            const idx = sst.intern(String(cell.value ?? ''));
            return `<c r="${ref}" t="s" s="${cell.style}"><v>${idx}</v></c>`;
          })
          .join('');
        const ht = rNum === 1 ? ' ht="26" customHeight="1"' : '';
        return `<row r="${rNum}"${ht}>${cellsXml}</row>`;
      })
      .join('');

    const paneXml =
      this.freezeRow > 0
        ? `<pane ySplit="${this.freezeRow}" topLeftCell="A${this.freezeRow + 1}" activePane="bottomLeft" state="frozen"/>`
        : '';

    const mergesXml =
      this.merges.length > 0
        ? `<mergeCells count="${this.merges.length}">${this.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
        : '';

    const validationsXml =
      this.validations.length > 0
        ? `<dataValidations count="${this.validations.length}">${this.validations
            .map(
              (v) =>
                `<dataValidation type="list" allowBlank="0" showInputMessage="1" showErrorMessage="1" sqref="${v.sqref}"><formula1>${xmlEscape(v.formula1)}</formula1></dataValidation>`
            )
            .join('')}</dataValidations>`
        : '';

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView tabSelected="${this.active ? 1 : 0}" workbookViewId="0">${paneXml}</sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="19"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  ${mergesXml}
  ${validationsXml}
</worksheet>`;
  }
}

class SharedStringTable {
  constructor() {
    this.map = new Map();
    this.list = [];
  }
  intern(str) {
    if (this.map.has(str)) return this.map.get(str);
    const idx = this.list.length;
    this.map.set(str, idx);
    this.list.push(str);
    return idx;
  }
  toXml() {
    const items = this.list.map((s) => `<si><t xml:space="preserve">${xmlEscape(s)}</t></si>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${this.list.length}" uniqueCount="${this.list.length}">${items}</sst>`;
  }
}

const CCAA_SHEET_ROWS = SORTED_CCAA_ENTRIES.map(([, info]) => [
  info.name,
  info.itpBrackets[0].rate / 100,
  info.itpReducedRate / 100,
  info.newBuildTaxRate / 100,
  info.ajdRate / 100,
]);

function buildBracketsExcelExpr(baseRef, brackets, mode = 'marginal') {
  if (mode === 'threshold') {
    let expr = `${baseRef}*${brackets[brackets.length - 1].rate / 100}`;
    for (let i = brackets.length - 2; i >= 0; i--) {
      const b = brackets[i];
      expr = `IF(${baseRef}<=${b.upTo},${baseRef}*${b.rate / 100},${expr})`;
    }
    return expr;
  }

  const terms = [];
  let prev = 0;
  for (const b of brackets) {
    const rateDec = b.rate / 100;
    if (prev === 0) {
      terms.push(b.upTo === Infinity ? `${baseRef}*${rateDec}` : `MIN(${baseRef},${b.upTo})*${rateDec}`);
    } else if (b.upTo === Infinity) {
      terms.push(`MAX(0,${baseRef}-${prev})*${rateDec}`);
    } else {
      terms.push(`MAX(0,MIN(${baseRef},${b.upTo})-${prev})*${rateDec}`);
    }
    prev = b.upTo;
  }
  return terms.join('+');
}

function buildExcelGeneralItpExpr(baseRef, ccaaRef) {
  let fallback = `${baseRef}*INDEX($E$5:$E$23,MATCH(${ccaaRef},$D$5:$D$23,0))`;
  const multi = SORTED_CCAA_ENTRIES.filter(([, info]) => info.itpBrackets.length > 1);
  for (let i = multi.length - 1; i >= 0; i--) {
    const [, info] = multi[i];
    const expr = buildBracketsExcelExpr(baseRef, info.itpBrackets, info.itpMode || 'marginal');
    fallback = `IF(${ccaaRef}="${info.name}",${expr},${fallback})`;
  }
  return fallback;
}

function buildExcelReducedItpExpr(baseRef, ccaaRef) {
  let fallback = `${baseRef}*INDEX($F$5:$F$23,MATCH(${ccaaRef},$D$5:$D$23,0))`;
  const multiRed = SORTED_CCAA_ENTRIES.filter(
    ([, info]) => Array.isArray(info.itpReducedBrackets) && info.itpReducedBrackets.length > 1
  );
  for (let i = multiRed.length - 1; i >= 0; i--) {
    const [, info] = multiRed[i];
    const expr = buildBracketsExcelExpr(baseRef, info.itpReducedBrackets, info.itpReducedMode || 'marginal');
    fallback = `IF(${ccaaRef}="${info.name}",${expr},${fallback})`;
  }
  return fallback;
}

function buildExcelAjdExpr(baseRef, ccaaRef) {
  let fallback = `${baseRef}*INDEX($H$5:$H$23,MATCH(${ccaaRef},$D$5:$D$23,0))`;
  const threshAjd = SORTED_CCAA_ENTRIES.filter(([, info]) => Boolean(info.ajdThreshold));
  for (let i = threshAjd.length - 1; i >= 0; i--) {
    const [, info] = threshAjd[i];
    const { fromInclusive, rate } = info.ajdThreshold;
    const expr = `IF(${baseRef}>=${fromInclusive},${baseRef}*${rate / 100},${baseRef}*${info.ajdRate / 100})`;
    fallback = `IF(${ccaaRef}="${info.name}",${expr},${fallback})`;
  }
  return fallback;
}

export function buildWorkbook() {
  const sst = new SharedStringTable();

  // 1. Resumen_Ejecutivo (active)
  const s1 = new SheetBuilder('Resumen_Ejecutivo', [34, 20, 4, 34, 22], 0, true);
  s1.set(1, 0, 'PisoNeto — Resumen Ejecutivo de Inversión Inmobiliaria (España)', 1);
  s1.merge('A1:E1');
  s1.set(2, 0, 'Edita solo las celdas azules en Gastos_Compra, Analisis_Alquiler y Control_Alquileres. Todas las fórmulas están conectadas.', 2);
  s1.merge('A2:E2');

  s1.set(4, 0, 'INDICADORES CLAVE DE LA OPERACIÓN', 3);
  s1.merge('A4:B4');
  s1.set(4, 3, 'RESUMEN CONTROL ANUAL (YTD)', 3);
  s1.merge('D4:E4');

  s1.set(5, 0, 'Inversión Total (Compra + Gastos + Reforma)', 14);
  s1.formula(5, 1, 'Analisis_Alquiler!B7', 15);
  s1.set(6, 0, 'Ahorro Total Necesario (Cash aportado)', 14);
  s1.formula(6, 1, 'Gastos_Compra!B23', 15);
  s1.set(7, 0, 'Rentabilidad Bruta', 14);
  s1.formula(7, 1, 'Analisis_Alquiler!B29', 16);
  s1.set(8, 0, 'Rentabilidad Neta (antes de IRPF)', 14);
  s1.formula(8, 1, 'Analisis_Alquiler!B30', 16);
  s1.set(9, 0, 'Rentabilidad Neta (después de IRPF)', 14);
  s1.formula(9, 1, 'Analisis_Alquiler!B31', 16);
  s1.set(10, 0, 'ROCE / Cash-on-Cash (sobre capital propio)', 14);
  s1.formula(10, 1, 'Analisis_Alquiler!B32', 16);
  s1.set(11, 0, 'Cashflow Mensual Neto (post-IRPF)', 14);
  s1.formula(11, 1, 'Analisis_Alquiler!B33', 15);
  s1.set(12, 0, 'Diagnóstico automático de viabilidad', 14);
  s1.formula(12, 1, 'IF(AND(B9>=0.05,B11>=0),"EXCELENTE: Neta >= 5% y Cashflow+",IF(B11>=0,"ACEPTABLE: Cashflow positivo","REVISAR: Cashflow negativo"))', 17);

  s1.set(5, 3, 'Rentas Esperadas (año)', 14);
  s1.formula(5, 4, 'Control_Alquileres!D16', 10);
  s1.set(6, 3, 'Rentas Reales Cobradas (YTD, incl. parciales)', 14);
  s1.formula(6, 4, 'SUM(Control_Alquileres!E4:E15)', 15);
  s1.set(7, 3, 'Gastos Deducibles Registrados', 14);
  s1.formula(7, 4, 'Control_Alquileres!K16', 10);
  s1.set(8, 3, 'Cashflow Real Acumulado (Control)', 14);
  s1.formula(8, 4, 'Control_Alquileres!L16', 15);
  s1.set(9, 3, 'Patrimonio Neto proyectado Año 10', 14);
  s1.formula(9, 4, "'Proyeccion_30_Años'!L15", 15);
  s1.set(10, 3, 'Patrimonio Neto proyectado Año 30', 14);
  s1.formula(10, 4, "'Proyeccion_30_Años'!L35", 15);
  s1.set(11, 3, 'Cashflow Acumulado 30 años', 14);
  s1.formula(11, 4, "'Proyeccion_30_Años'!M35", 15);

  s1.set(14, 0, 'GUÍA RÁPIDA DE COLORES', 3);
  s1.merge('A14:E14');
  s1.set(15, 0, 'Celdas con texto AZUL y fondo azul claro = Datos editables por el inversor.', 2);
  s1.merge('A15:E15');
  s1.set(16, 0, 'Celdas en negro/verde = Fórmulas automáticas protegidas por lógica (no sobrescribir).', 2);
  s1.merge('A16:E16');

  // 2. Gastos_Compra
  const s2 = new SheetBuilder('Gastos_Compra', [38, 18, 4, 26, 12, 12, 12, 12], 0, false);
  s2.set(1, 0, 'Gastos de Compra e Impuestos por Comunidad Autónoma (España)', 1);
  s2.merge('A1:H1');
  s2.set(2, 0, 'Normativa vigente 2026: soporta tramos progresivos (ej. Cataluña) y salto de C. Valenciana (>1M € al 11% sobre toda la base desde 01/06/2026).', 2);
  s2.merge('A2:H2');

  s2.set(4, 0, 'PARÁMETROS DE COMPRA (EDITABLES)', 3);
  s2.merge('A4:B4');
  s2.set(5, 0, 'Comunidad Autónoma (exacta según tabla)', 9);
  s2.set(5, 1, 'Cataluña', 5);
  s2.set(6, 0, 'Tipo de vivienda ("Segunda mano" / "Obra nueva")', 9);
  s2.set(6, 1, 'Segunda mano', 5);
  s2.set(7, 0, 'Perfil comprador ("General" / "Reducido")', 9);
  s2.set(7, 1, 'General', 5);
  s2.set(8, 0, 'Precio de compraventa escriturado', 9);
  s2.set(8, 1, 220000, 6);
  s2.set(9, 0, 'Valor de referencia Catastro (0 = igual precio)', 9);
  s2.set(9, 1, 205000, 6);
  s2.set(10, 0, '% Financiación hipoteca (LTV)', 9);
  s2.set(10, 1, 0.8, 7);
  s2.set(11, 0, 'Presupuesto de reforma / amueblamiento', 9);
  s2.set(11, 1, 8000, 6);
  s2.set(12, 0, 'Comisión agencia comprador (sin IVA)', 9);
  s2.set(12, 1, 0, 7);

  s2.set(14, 0, 'DESGLOSE FISCAL Y DE FORMALIZACIÓN', 3);
  s2.merge('A14:B14');
  s2.set(15, 0, 'Base imponible ITP / AJD (Mayor entre precio y Catastro)', 9);
  s2.formula(15, 1, 'MAX(B8,B9)', 10);
  s2.set(16, 0, 'Impuesto Principal (ITP o IVA/IGIC/IPSI)', 9);
  s2.formula(
    16,
    1,
    `IF(B6="Segunda mano",IF(B7="Reducido",${buildExcelReducedItpExpr('B15', 'B5')},${buildExcelGeneralItpExpr('B15', 'B5')}),B8*INDEX($G$5:$G$23,MATCH(B5,$D$5:$D$23,0)))`,
    10
  );
  s2.addListValidation('B5', '$D$5:$D$23');
  s2.addListValidation('B6', '"Segunda mano,Obra nueva"');
  s2.addListValidation('B7', '"General,Reducido"');
  s2.set(17, 0, 'AJD Obra Nueva (0 € en segunda mano)', 9);
  s2.formula(17, 1, `IF(B6="Obra nueva",${buildExcelAjdExpr('B15', 'B5')},0)`, 10);
  s2.set(18, 0, 'Notaría + Registro + Gestoría compraventa', 9);
  s2.formula(18, 1, 'MIN(1650,MAX(600,480+B8*0.0022))+MIN(950,MAX(380,260+B8*0.0014))+350', 10);
  s2.set(19, 0, 'Tasación hipoteca (Ley 5/2019)', 9);
  s2.formula(19, 1, 'IF(B10>0,420,0)', 10);
  s2.set(20, 0, 'Honorarios agencia (con 21% IVA)', 9);
  s2.formula(20, 1, 'B8*B12*1.21', 10);
  s2.set(21, 0, 'TOTAL GASTOS E IMPUESTOS COMPRA', 18);
  s2.formula(21, 1, 'SUM(B16:B20)', 19);
  s2.set(22, 0, 'Importe Hipoteca estimada', 9);
  s2.formula(22, 1, 'B8*B10', 10);
  s2.set(23, 0, 'AHORRO TOTAL NECESARIO (Entrada + Gastos + Reforma)', 18);
  s2.formula(23, 1, '(B8-B22)+B21+B11', 19);
  s2.set(24, 0, '% Gastos sobre precio de compra', 9);
  s2.formula(24, 1, 'IF(B8>0,B21/B8,0)', 11);

  s2.set(4, 3, 'Comunidad Autónoma', 4);
  s2.set(4, 4, 'ITP Gen.', 4);
  s2.set(4, 5, 'ITP Red.', 4);
  s2.set(4, 6, 'IVA/IGIC', 4);
  s2.set(4, 7, 'AJD', 4);
  CCAA_SHEET_ROWS.forEach((r, idx) => {
    const rowNum = 5 + idx;
    s2.set(rowNum, 3, r[0], 9);
    s2.set(rowNum, 4, r[1], 11);
    s2.set(rowNum, 5, r[2], 11);
    s2.set(rowNum, 6, r[3], 11);
    s2.set(rowNum, 7, r[4], 11);
  });

  // 3. Analisis_Alquiler
  const s3 = new SheetBuilder('Analisis_Alquiler', [42, 22, 4, 36, 20], 0, false);
  s3.set(1, 0, 'Análisis de Rentabilidad Neta, Habitaciones e IRPF (España)', 1);
  s3.merge('A1:E1');
  s3.set(2, 0, 'Conectado automáticamente con Gastos_Compra. Admite alquiler tradicional y por habitaciones.', 2);
  s3.merge('A2:E2');

  s3.set(4, 0, 'INVERSIÓN INICIAL (CONECTADA)', 3);
  s3.merge('A4:B4');
  s3.set(5, 0, 'Precio de compra', 9);
  s3.formula(5, 1, 'Gastos_Compra!B8', 10);
  s3.set(6, 0, 'Gastos e impuestos de compra + Reforma', 9);
  s3.formula(6, 1, 'Gastos_Compra!B21+Gastos_Compra!B11', 10);
  s3.set(7, 0, 'INVERSIÓN TOTAL DEL ACTIVO', 18);
  s3.formula(7, 1, 'B5+B6', 19);
  s3.set(8, 0, 'Importe Hipoteca', 9);
  s3.formula(8, 1, 'Gastos_Compra!B22', 10);
  s3.set(9, 0, 'Capital propio invertido', 9);
  s3.formula(9, 1, 'MAX(0,B7-B8)', 10);

  s3.set(11, 0, 'INGRESOS Y GASTOS DE EXPLOTACIÓN', 3);
  s3.merge('A11:B11');
  s3.set(12, 0, 'Modalidad ("Tradicional" / "Habitaciones")', 9);
  s3.set(12, 1, 'Tradicional', 5);
  s3.set(13, 0, 'Renta mensual piso completo (si Tradicional)', 9);
  s3.set(13, 1, 1150, 6);
  s3.set(14, 0, 'Nº habitaciones (si Habitaciones)', 9);
  s3.set(14, 1, 4, 8);
  s3.set(15, 0, 'Renta media por habitación (si Habitaciones)', 9);
  s3.set(15, 1, 390, 6);
  s3.set(16, 0, 'Meses ocupados al año (ej. 11,5)', 9);
  s3.set(16, 1, 11.5, 13);
  s3.set(17, 0, 'Ingresos brutos anuales (12 meses)', 9);
  s3.formula(17, 1, 'IF(B12="Habitaciones",B14*B15,B13)*12', 10);
  s3.set(18, 0, 'Ingresos efectivos anuales (según ocupación)', 18);
  s3.formula(18, 1, 'IF(B12="Habitaciones",B14*B15,B13)*B16', 19);

  s3.set(4, 3, 'GASTOS ANUALES (OPEX), HIPOTECA E IRPF', 3);
  s3.merge('D4:E4');
  s3.set(5, 3, 'Comunidad mensual', 9);
  s3.set(5, 4, 60, 6);
  s3.set(6, 3, 'IBI + basuras anuales', 9);
  s3.set(6, 4, 480, 6);
  s3.set(7, 3, 'Seguro hogar anual', 9);
  s3.set(7, 4, 260, 6);
  s3.set(8, 3, '% Seguro impago s/ renta efectiva', 9);
  s3.set(8, 4, 0.04, 7);
  s3.set(9, 3, '% Provisión mantenimiento s/ renta', 9);
  s3.set(9, 4, 0.05, 7);
  s3.set(10, 3, 'Suministros mensuales a tu cargo', 9);
  s3.set(10, 4, 0, 6);
  s3.set(11, 3, 'Otros gastos anuales deducibles', 9);
  s3.set(11, 4, 150, 6);
  s3.set(12, 3, 'TOTAL OPEX ANUAL', 18);
  s3.formula(12, 4, 'E5*12+E6+E7+B18*(E8+E9)+E10*12+E11', 19);

  s3.set(14, 3, 'TIN hipoteca anual', 9);
  s3.set(14, 4, 0.0285, 7);
  s3.set(15, 3, 'Plazo hipoteca (años)', 9);
  s3.set(15, 4, 25, 8);
  s3.set(16, 3, 'Cuota mensual hipoteca', 9);
  s3.formula(16, 4, 'IF(AND(B8>0,E15>0),PMT(E14/12,E15*12,-B8),0)', 10);
  s3.set(17, 3, 'Cuota anual hipoteca', 9);
  s3.formula(17, 4, 'E16*12', 10);
  s3.set(18, 3, 'Intereses deducibles Año 1 (prorrateados)', 9);
  s3.formula(18, 4, 'IF(AND(B8>0,E15>0),MIN(B18,(E17-(B8-MAX(0,FV(E14/12,12,E16,-B8))))*(B16/12)),0)', 10);

  s3.set(20, 3, '% Valor construcción (amortización 3%)', 9);
  s3.set(20, 4, 0.7, 7);
  s3.set(21, 3, 'Amortización fiscal anual (3%)', 9);
  s3.formula(21, 4, '(B5+Gastos_Compra!B21)*E20*0.03+Gastos_Compra!B11*0.03', 10);
  s3.set(22, 3, 'Tipo marginal IRPF', 9);
  s3.set(22, 4, 0.3, 7);
  s3.set(23, 3, 'Reducción IRPF (0% a 100%, RDL 29/2026 o transitorio)', 9);
  s3.set(23, 4, 0.5, 7);
  s3.set(24, 3, 'Base imponible IRPF reducida (prorrateada, sin provisión)', 9);
  s3.formula(24, 4, 'MAX(0,B18-((E5*12+E6+E7+E10*12+E11)*(B16/12)+B18*E8)-E18-E21*(B16/12))*(1-E23)', 10);
  s3.set(25, 3, 'Impuesto IRPF anual estimado', 18);
  s3.formula(25, 4, 'E24*E22', 19);

  s3.set(27, 0, 'RESULTADOS DE RENTABILIDAD Y CASHFLOW', 3);
  s3.merge('A27:B27');
  s3.set(28, 0, 'NOI (Beneficio operativo neto anual)', 9);
  s3.formula(28, 1, 'B18-E12', 10);
  s3.set(29, 0, 'Rentabilidad Bruta', 9);
  s3.formula(29, 1, 'IF(B7>0,B17/B7,0)', 11);
  s3.set(30, 0, 'Rentabilidad Neta (antes de IRPF)', 9);
  s3.formula(30, 1, 'IF(B7>0,B28/B7,0)', 11);
  s3.set(31, 0, 'Rentabilidad Neta (después de IRPF)', 18);
  s3.formula(31, 1, 'IF(B7>0,(B28-E25)/B7,0)', 20);
  s3.set(32, 0, 'ROCE / Cash-on-Cash (sobre capital propio)', 18);
  s3.formula(32, 1, 'IF(B9>0,(B28-E17-E25)/B9,0)', 20);
  s3.set(33, 0, 'Cashflow Mensual Neto (después de hipoteca e IRPF)', 18);
  s3.formula(33, 1, '(B28-E17-E25)/12', 19);

  // 4. Proyeccion_30_Años
  const s4 = new SheetBuilder('Proyeccion_30_Años', [8, 15, 14, 13, 13, 14, 13, 13, 15, 12, 15, 16, 16, 12], 5, false);
  s4.set(1, 0, 'Proyección Financiera y Patrimonial a 30 Años', 1);
  s4.merge('A1:N1');
  s4.set(2, 0, 'Hipótesis macro editables:', 3);
  s4.set(2, 1, 'Revalorización anual:', 9);
  s4.set(2, 2, 0.025, 7);
  s4.set(2, 3, 'Subida anual renta:', 9);
  s4.set(2, 4, 0.025, 7);
  s4.set(2, 5, 'Inflación gastos:', 9);
  s4.set(2, 6, 0.02, 7);

  const headers4 = [
    'Año',
    'Valor Inmueble',
    'Renta Anual',
    'OPEX Anual',
    'NOI',
    'Cuota Hipoteca',
    'Intereses',
    'Amort. Capital',
    'Saldo Hipoteca',
    'IRPF Est.',
    'Cashflow Neto',
    'Patrimonio Neto',
    'Cashflow Acum.',
    'ROI Total %',
  ];
  headers4.forEach((h, c) => s4.set(5, c, h, 4));

  for (let yr = 1; yr <= 30; yr++) {
    const r = 5 + yr;
    const prevR = r - 1;
    s4.set(r, 0, yr, 12);
    // Valor Inmueble
    s4.formula(r, 1, yr === 1 ? 'Analisis_Alquiler!B5*(1+$C$2)' : `B${prevR}*(1+$C$2)`, 10);
    // Renta Anual
    s4.formula(r, 2, yr === 1 ? 'Analisis_Alquiler!B18' : `C${prevR}*(1+$E$2)`, 10);
    // OPEX Anual
    s4.formula(r, 3, yr === 1 ? 'Analisis_Alquiler!E12' : `D${prevR}*(1+$G$2)`, 10);
    // NOI
    s4.formula(r, 4, `C${r}-D${r}`, 10);
    // Exact monthly French amortization schedule via FV (ends cleanly at 0.00 at maturity)
    const prevBalRef = yr === 1 ? 'Analisis_Alquiler!$B$8' : `I${prevR}`;
    s4.formula(
      r,
      5,
      `IF(AND(A${r}<=Analisis_Alquiler!$E$15,Analisis_Alquiler!$B$8>0,Analisis_Alquiler!$E$15>0),Analisis_Alquiler!$E$17,0)`,
      10
    );
    s4.formula(
      r,
      8,
      `IF(AND(A${r}<=Analisis_Alquiler!$E$15,Analisis_Alquiler!$B$8>0,Analisis_Alquiler!$E$15>0),MAX(0,FV(Analisis_Alquiler!$E$14/12,A${r}*12,Analisis_Alquiler!$E$16,-Analisis_Alquiler!$B$8)),0)`,
      10
    );
    s4.formula(r, 7, `IF(F${r}>0,MAX(0,${prevBalRef}-I${r}),0)`, 10);
    s4.formula(r, 6, `IF(F${r}>0,MAX(0,F${r}-H${r}),0)`, 10);
    // IRPF Est. (prorated by rented fraction on fixed bills/interest/amortization, without double-prorating default insurance and excluding maintenance provision)
    s4.formula(
      r,
      9,
      `MAX(0,C${r}-((D${r}-C${r}*(Analisis_Alquiler!$E$8+Analisis_Alquiler!$E$9))*(Analisis_Alquiler!$B$16/12)+C${r}*Analisis_Alquiler!$E$8)-MIN(C${r},G${r}*(Analisis_Alquiler!$B$16/12))-Analisis_Alquiler!$E$21*(Analisis_Alquiler!$B$16/12))*(1-Analisis_Alquiler!$E$23)*Analisis_Alquiler!$E$22`,
      10
    );
    // Cashflow Neto
    s4.formula(r, 10, `E${r}-F${r}-J${r}`, 10);
    // Patrimonio Neto (Valor - Saldo)
    s4.formula(r, 11, `B${r}-I${r}`, 10);
    // Cashflow Acumulado
    s4.formula(r, 12, yr === 1 ? `K${r}` : `M${prevR}+K${r}`, 10);
    // ROI Total % = (Patrimonio Neto + Cashflow Acum - Capital Propio) / Capital Propio
    s4.formula(
      r,
      13,
      `IF(Analisis_Alquiler!$B$9>0,(L${r}+M${r}-Analisis_Alquiler!$B$9)/Analisis_Alquiler!$B$9,0)`,
      11
    );
  }

  // 5. Control_Alquileres
  const s5 = new SheetBuilder('Control_Alquileres', [13, 24, 15, 15, 15, 13, 13, 13, 15, 13, 15, 16], 3, false);
  s5.set(1, 0, 'Control Mensual de Alquileres y Gastos Deducibles (Año en curso)', 1);
  s5.merge('A1:L1');
  const headers5 = [
    'Mes',
    'Inquilino / Unidad',
    'Modalidad',
    'Renta Esperada',
    'Renta Cobrada',
    'Estado',
    'Comunidad',
    'IBI / Seguros',
    'Mantenimiento',
    'Suministros',
    'Total Gastos',
    'Cashflow Mes',
  ];
  headers5.forEach((h, c) => s5.set(3, c, h, 4));

  const months = [
    ['Enero', 'Piso Completo · Contrato LAU', 'Tradicional', 1150, 1150, 'Cobrado', 60, 40, 0, 0],
    ['Febrero', 'Piso Completo · Contrato LAU', 'Tradicional', 1150, 1150, 'Cobrado', 60, 40, 85, 0],
    ['Marzo', 'Piso Completo · Contrato LAU', 'Tradicional', 1150, 1150, 'Cobrado', 60, 520, 0, 0],
    ['Abril', 'Piso Completo · Contrato LAU', 'Tradicional', 1150, 0, 'Pendiente', 60, 0, 0, 0],
    ['Mayo', 'Piso Completo · Contrato LAU', 'Tradicional', 1150, 0, 'Pendiente', 60, 0, 0, 0],
    ['Junio', 'Piso Completo · Contrato LAU', 'Tradicional', 1150, 0, 'Pendiente', 60, 260, 0, 0],
    ['Julio', 'Piso Completo · Contrato LAU', 'Tradicional', 1150, 0, 'Pendiente', 60, 0, 0, 0],
    ['Agosto', 'Piso Completo · Contrato LAU', 'Tradicional', 1150, 0, 'Pendiente', 60, 0, 0, 0],
    ['Septiembre', 'Piso Completo · Contrato LAU', 'Tradicional', 1150, 0, 'Pendiente', 60, 0, 0, 0],
    ['Octubre', 'Piso Completo · Contrato LAU', 'Tradicional', 1150, 0, 'Pendiente', 60, 0, 0, 0],
    ['Noviembre', 'Piso Completo · Contrato LAU', 'Tradicional', 1150, 0, 'Pendiente', 60, 0, 0, 0],
    ['Diciembre', 'Piso Completo · Contrato LAU', 'Tradicional', 1150, 0, 'Pendiente', 60, 0, 0, 0],
  ];

  months.forEach((m, idx) => {
    const r = 4 + idx;
    s5.set(r, 0, m[0], 9);
    s5.set(r, 1, m[1], 5);
    s5.set(r, 2, m[2], 5);
    s5.set(r, 3, m[3], 6);
    s5.set(r, 4, m[4], 6);
    s5.set(r, 5, m[5], 5);
    s5.set(r, 6, m[6], 6);
    s5.set(r, 7, m[7], 6);
    s5.set(r, 8, m[8], 6);
    s5.set(r, 9, m[9], 6);
    s5.formula(r, 10, `SUM(G${r}:J${r})`, 10);
    s5.formula(r, 11, `E${r}-K${r}`, 10);
  });

  s5.set(16, 0, 'TOTAL ANUAL', 18);
  s5.set(16, 1, '12 meses', 18);
  s5.set(16, 2, '-', 18);
  for (let c = 3; c <= 11; c++) {
    if (c === 5) {
      s5.set(16, c, '-', 18);
    } else {
      const letter = colLetter(c);
      s5.formula(16, c, `SUM(${letter}4:${letter}15)`, 19);
    }
  }

  const sheets = [s1, s2, s3, s4, s5];

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
  ${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n  ')}
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheets.map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('\n    ')}
  </sheets>
  <calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n  ')}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId${sheets.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`;

  const sheetXmlEntries = sheets.map((s, i) => ({
    name: `xl/worksheets/sheet${i + 1}.xml`,
    data: s.toXml(sst),
  }));

  const entries = [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
    { name: 'xl/styles.xml', data: buildStylesXml() },
    { name: 'xl/sharedStrings.xml', data: sst.toXml() },
    ...sheetXmlEntries,
  ];

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  const zipBuf = createZip(entries);
  fs.writeFileSync(OUTPUT_PATH, zipBuf);
  return { path: OUTPUT_PATH, bytes: zipBuf.length };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const res = buildWorkbook();
  console.log(`Generated ${res.path} (${res.bytes} bytes).`);
}
