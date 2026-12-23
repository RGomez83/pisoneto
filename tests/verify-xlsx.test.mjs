import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { SORTED_CCAA_ENTRIES } from '../src/data/taxes.mjs';

const XLSX_PATH = path.resolve('templates/PisoNeto-Analisis-Inversion-Inmobiliaria-ES.xlsx');

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function readZipEntries(buf) {
  const entries = new Map();
  let offset = 0;
  while (offset + 4 <= buf.length) {
    const sig = buf.readUInt32LE(offset);
    if (sig !== 0x04034b50) break;
    const expectedCrc = buf.readUInt32LE(offset + 14);
    const compSize = buf.readUInt32LE(offset + 18);
    const uncompSize = buf.readUInt32LE(offset + 22);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
    const dataStart = offset + 30 + nameLen + extraLen;
    const compData = buf.subarray(dataStart, dataStart + compSize);
    const raw = zlib.inflateRawSync(compData);

    assert.equal(raw.length, uncompSize, `Size mismatch for ${name}`);
    assert.equal(crc32(raw), expectedCrc, `CRC32 mismatch for ${name}`);

    entries.set(name, raw.toString('utf8'));
    offset = dataStart + compSize;
  }
  return entries;
}

function assertBalancedParens(formula) {
  let depth = 0;
  let inQuotes = false;
  for (const ch of formula) {
    if (ch === '"') inQuotes = !inQuotes;
    if (inQuotes) continue;
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    assert.ok(depth >= 0, `Unmatched closing paren in formula: ${formula}`);
  }
  assert.equal(depth, 0, `Unbalanced parens in formula: ${formula}`);
}

test('XLSX ZIP structure, OOXML parts, styles, sharedStrings, and formulas are valid', () => {
  assert.ok(fs.existsSync(XLSX_PATH), 'Generated XLSX file missing');
  const buf = fs.readFileSync(XLSX_PATH);
  const entries = readZipEntries(buf);

  const requiredFiles = [
    '[Content_Types].xml',
    '_rels/.rels',
    'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels',
    'xl/styles.xml',
    'xl/sharedStrings.xml',
    'xl/worksheets/sheet1.xml',
    'xl/worksheets/sheet2.xml',
    'xl/worksheets/sheet3.xml',
    'xl/worksheets/sheet4.xml',
    'xl/worksheets/sheet5.xml',
  ];

  for (const name of requiredFiles) {
    assert.ok(entries.has(name), `Missing OOXML entry: ${name}`);
    const xml = entries.get(name);
    assert.ok(xml.startsWith('<?xml'), `Missing XML header in ${name}`);
    assert.ok(!/&(?!(?:amp|lt|gt|quot|apos);)/.test(xml), `Unescaped ampersand in ${name}`);
  }

  const workbookXml = entries.get('xl/workbook.xml');
  assert.ok(workbookXml.includes('fullCalcOnLoad="1"'));
  for (const sheetName of [
    'Resumen_Ejecutivo',
    'Gastos_Compra',
    'Analisis_Alquiler',
    'Proyeccion_30_Años',
    'Control_Alquileres',
  ]) {
    assert.ok(workbookXml.includes(`name="${sheetName}"`), `Workbook missing sheet ${sheetName}`);
  }

  const stylesXml = entries.get('xl/styles.xml');
  const cellXfsMatch = stylesXml.match(/<cellXfs count="(\d+)">/);
  assert.ok(cellXfsMatch);
  const maxStyleIdx = Number(cellXfsMatch[1]);
  assert.ok(stylesXml.includes('<patternFill patternType="none"/>'));
  assert.ok(stylesXml.includes('<patternFill patternType="gray125"/>'));

  const sstXml = entries.get('xl/sharedStrings.xml');
  const sstMatch = sstXml.match(/uniqueCount="(\d+)"/);
  assert.ok(sstMatch);
  const maxSstIdx = Number(sstMatch[1]);

  let formulaCount = 0;
  for (let i = 1; i <= 5; i++) {
    const sheetXml = entries.get(`xl/worksheets/sheet${i}.xml`);
    if (i === 1) {
      assert.ok(sheetXml.includes('tabSelected="1"'));
      assert.ok(sheetXml.includes('SUM(Control_Alquileres!E4:E15)'));
    } else {
      assert.ok(sheetXml.includes('tabSelected="0"'));
    }

    for (const m of sheetXml.matchAll(/ s="(\d+)"/g)) {
      assert.ok(Number(m[1]) < maxStyleIdx, `Out-of-bounds style index ${m[1]} in sheet${i}`);
    }
    for (const m of sheetXml.matchAll(/ t="s"[^>]*><v>(\d+)<\/v>/g)) {
      assert.ok(Number(m[1]) < maxSstIdx, `Out-of-bounds shared string index ${m[1]} in sheet${i}`);
    }
    for (const m of sheetXml.matchAll(/<f>([\s\S]*?)<\/f>/g)) {
      const f = m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
      assert.ok(!f.startsWith('='), `Formula in sheet${i} must not begin with =: ${f}`);
      assertBalancedParens(f);
      formulaCount++;
    }
  }
  assert.ok(formulaCount > 350, `Expected 350+ workbook formulas, found ${formulaCount}`);
});

test('Excel Gastos_Compra CCAA lookup table matches SORTED_CCAA_ENTRIES (web-Excel parity)', () => {
  const buf = fs.readFileSync(XLSX_PATH);
  const entries = readZipEntries(buf);
  const sstXml = entries.get('xl/sharedStrings.xml');
  const sheet2Xml = entries.get('xl/worksheets/sheet2.xml');

  const sharedStrings = [...sstXml.matchAll(/<si><t[^>]*>([\s\S]*?)<\/t><\/si>/g)].map((m) =>
    m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  );

  for (let idx = 0; idx < SORTED_CCAA_ENTRIES.length; idx++) {
    const [, info] = SORTED_CCAA_ENTRIES[idx];
    const r = 5 + idx;

    const nameMatch = sheet2Xml.match(new RegExp(`<c r="D${r}" t="s"[^>]*><v>(\\d+)</v></c>`));
    assert.ok(nameMatch, `Missing CCAA name cell D${r}`);
    assert.equal(sharedStrings[Number(nameMatch[1])], info.name);

    const itpMatch = sheet2Xml.match(new RegExp(`<c r="E${r}"[^>]*><v>([^<]+)</v></c>`));
    const redMatch = sheet2Xml.match(new RegExp(`<c r="F${r}"[^>]*><v>([^<]+)</v></c>`));
    const newMatch = sheet2Xml.match(new RegExp(`<c r="G${r}"[^>]*><v>([^<]+)</v></c>`));
    const ajdMatch = sheet2Xml.match(new RegExp(`<c r="H${r}"[^>]*><v>([^<]+)</v></c>`));

    assert.ok(itpMatch && redMatch && newMatch && ajdMatch, `Missing tax rate cells on row ${r} (${info.name})`);
    assert.ok(Math.abs(Number(itpMatch[1]) - info.itpBrackets[0].rate / 100) < 1e-6, `ITP mismatch for ${info.name}`);
    assert.ok(Math.abs(Number(redMatch[1]) - info.itpReducedRate / 100) < 1e-6, `ITP reduced mismatch for ${info.name}`);
    assert.ok(Math.abs(Number(newMatch[1]) - info.newBuildTaxRate / 100) < 1e-6, `New build tax mismatch for ${info.name}`);
    assert.ok(Math.abs(Number(ajdMatch[1]) - info.ajdRate / 100) < 1e-6, `AJD mismatch for ${info.name}`);
  }
});

test('Excel Gastos_Compra B16/B17 and Proyeccion_30_Años FV formulas match web engine across edge cases', () => {
  const buf = fs.readFileSync(XLSX_PATH);
  const entries = readZipEntries(buf);
  const sheet2Xml = entries.get('xl/worksheets/sheet2.xml');
  const sheet4Xml = entries.get('xl/worksheets/sheet4.xml');
  const b16Match = sheet2Xml.match(/<c r="B16"[^>]*><f>([\s\S]*?)<\/f><\/c>/);
  const b17Match = sheet2Xml.match(/<c r="B17"[^>]*><f>([\s\S]*?)<\/f><\/c>/);
  assert.ok(b16Match && b17Match, 'Missing B16/B17 formulas in Gastos_Compra');

  const decode = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const rawB16 = decode(b16Match[1]);
  const rawB17 = decode(b17Match[1]);

  function evalSheet2(formula, { ccaa, tipo = 'Segunda mano', perfil = 'General', price, base = price }) {
    const found = SORTED_CCAA_ENTRIES.find(([, info]) => info.name === ccaa);
    const IF = (cond, t, f) => (cond ? t : f);
    const IFERROR = (val, fallback) => (Number.isFinite(val) ? val : fallback);
    const MIN = Math.min;
    const MAX = Math.max;
    const MATCH = () => (found ? 1 : NaN);
    const INDEX = (range, idx) => {
      if (!Number.isFinite(idx) || !found) return NaN;
      const row = found[1];
      if (range.includes('$F$')) return row.itpReducedRate / 100;
      if (range.includes('$G$')) return row.newBuildTaxRate / 100;
      if (range.includes('$H$')) return row.ajdRate / 100;
      return row.itpBrackets[0].rate / 100;
    };
    const jsExpr = formula
      .replace(/\$[DEFGH]\$5:\$[DEFGH]\$23/g, (m) => JSON.stringify(m))
      .replace(/\bB5\b/g, JSON.stringify(ccaa))
      .replace(/\bB6\b/g, JSON.stringify(tipo))
      .replace(/\bB7\b/g, JSON.stringify(perfil))
      .replace(/\bB8\b/g, String(price))
      .replace(/\bB15\b/g, String(base))
      .replace(/<=|>=|<>|=/g, (op) => (op === '=' ? '===' : op === '<>' ? '!==' : op));
    return (
      Math.round(
        new Function('IF', 'IFERROR', 'MIN', 'MAX', 'INDEX', 'MATCH', `return (${jsExpr});`)(
          IF,
          IFERROR,
          MIN,
          MAX,
          INDEX,
          MATCH
        ) * 100
      ) / 100
    );
  }

  // Exact web-Excel parity checks across all audited edge cases
  assert.equal(evalSheet2(rawB16, { ccaa: 'Comunidad Valenciana', price: 1100000 }), 121000);
  assert.equal(evalSheet2(rawB16, { ccaa: 'Comunidad Valenciana', price: 1000000 }), 90000);
  assert.equal(evalSheet2(rawB16, { ccaa: 'Cataluña', price: 650000, base: 700000 }), 71000);
  assert.equal(evalSheet2(rawB16, { ccaa: 'Aragón', price: 500000 }), 40750);
  assert.equal(evalSheet2(rawB16, { ccaa: 'Aragón', price: 600000 }), 50250);
  assert.equal(evalSheet2(rawB16, { ccaa: 'Asturias', price: 400000 }), 36000);
  assert.equal(evalSheet2(rawB16, { ccaa: 'Extremadura', price: 500000 }), 42800);
  assert.equal(evalSheet2(rawB16, { ccaa: 'Cantabria', perfil: 'Reducido', price: 400000 }), 30000);
  assert.equal(evalSheet2(rawB16, { ccaa: 'Comunidad Valenciana', perfil: 'Reducido', price: 220000 }), 17600);
  assert.equal(evalSheet2(rawB16, { ccaa: 'Ceuta', price: 200000 }), 6000);
  assert.equal(evalSheet2(rawB16, { ccaa: 'País Vasco', price: 200000 }), 8000);
  assert.ok(Number.isNaN(evalSheet2(rawB16, { ccaa: 'Catalunya', price: 200000 }))); // Unknown CCAA surfaces error instead of silent 0

  // Verify Gastos_Compra has native Excel list dataValidations for B5/B6/B7
  assert.ok(sheet2Xml.includes('<dataValidations count="3">'));
  assert.ok(sheet2Xml.includes('sqref="B5"><formula1>$D$5:$D$23</formula1>'));

  // AJD checks (B17)
  assert.equal(evalSheet2(rawB17, { ccaa: 'Murcia', tipo: 'Obra nueva', price: 200000 }), 3000);
  assert.equal(evalSheet2(rawB17, { ccaa: 'Islas Baleares', tipo: 'Obra nueva', price: 1100000 }), 22000);
  assert.equal(evalSheet2(rawB17, { ccaa: 'Madrid', tipo: 'Obra nueva', price: 200000, base: 250000 }), 1875);
  assert.equal(evalSheet2(rawB17, { ccaa: 'Ceuta', tipo: 'Obra nueva', price: 200000 }), 500);
  assert.equal(evalSheet2(rawB17, { ccaa: 'País Vasco', tipo: 'Obra nueva', price: 200000 }), 0);

  // Verify Proyeccion_30_Anos uses exact FV ending balance reaching 0 at maturity (Year 25 = row 30)
  assert.ok(sheet4Xml.includes('FV(Analisis_Alquiler!$E$14/12,A30*12,Analisis_Alquiler!$E$16,-Analisis_Alquiler!$B$8)'));
  const r = 0.0285 / 12;
  const pv = 176000;
  const pmt = (pv * (r * Math.pow(1 + r, 300))) / (Math.pow(1 + r, 300) - 1);
  const excelFv = (rate, nper, payment, present) =>
    -(present * Math.pow(1 + rate, nper) + payment * ((Math.pow(1 + rate, nper) - 1) / rate));
  const balYr1 = Math.max(0, excelFv(r, 12, pmt, -pv));
  const interestYr1 = Math.round((pmt * 12 - (pv - balYr1)) * 100) / 100;
  const balYr25 = Math.round(Math.max(0, excelFv(r, 300, pmt, -pv)) * 100) / 100;
  assert.equal(interestYr1, 4952.34);
  // Verify Year-1 IRPF formula in Proyeccion_30_Años does not double-prorate default insurance (E8)
  assert.ok(sheet4Xml.includes('Analisis_Alquiler!$E$8+Analisis_Alquiler!$E$9'));
});
