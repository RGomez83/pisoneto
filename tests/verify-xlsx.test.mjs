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
    'Proyeccion_30_Anos',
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
      assert.ok(sheetXml.includes('SUMIF(Control_Alquileres!'));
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

test('Excel Gastos_Compra B16 formula computes exact threshold (Valencia 1.1M=121k) and brackets (Cataluna 700k=71k)', () => {
  const buf = fs.readFileSync(XLSX_PATH);
  const entries = readZipEntries(buf);
  const sheet2Xml = entries.get('xl/worksheets/sheet2.xml');
  const b16Match = sheet2Xml.match(/<c r="B16"[^>]*><f>([\s\S]*?)<\/f><\/c>/);
  assert.ok(b16Match, 'Missing B16 formula in Gastos_Compra');

  const rawFormula = b16Match[1]
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

  assert.ok(rawFormula.includes('IF(B5="Comunidad Valenciana",IF(B15<=1000000,B15*0.09,B15*0.11)'));
  assert.ok(rawFormula.includes('IF(B5="Cataluña",MIN(B15,600000)*0.1+MAX(0,MIN(B15,900000)-600000)*0.11'));

  function evalB16({ ccaa, tipo = 'Segunda mano', perfil = 'General', base }) {
    const row = SORTED_CCAA_ENTRIES.find(([, info]) => info.name === ccaa)[1];
    const IF = (cond, t, f) => (cond ? t : f);
    const MIN = Math.min;
    const MAX = Math.max;
    const MATCH = () => 1;
    const INDEX = (range) => {
      if (range.includes('$F$')) return row.itpReducedRate / 100;
      if (range.includes('$G$')) return row.newBuildTaxRate / 100;
      return row.itpBrackets[0].rate / 100;
    };
    const jsExpr = rawFormula
      .replace(/\$[DEFG]\$5:\$[DEFG]\$23/g, (m) => JSON.stringify(m))
      .replace(/\bB5\b/g, JSON.stringify(ccaa))
      .replace(/\bB6\b/g, JSON.stringify(tipo))
      .replace(/\bB7\b/g, JSON.stringify(perfil))
      .replace(/\bB8\b/g, String(base))
      .replace(/\bB15\b/g, String(base))
      .replace(/<=|>=|<>|=/g, (op) => (op === '=' ? '===' : op === '<>' ? '!==' : op));
    return Math.round(new Function('IF', 'MIN', 'MAX', 'INDEX', 'MATCH', `return (${jsExpr});`)(IF, MIN, MAX, INDEX, MATCH) * 100) / 100;
  }

  assert.equal(evalB16({ ccaa: 'Comunidad Valenciana', base: 1100000 }), 121000);
  assert.equal(evalB16({ ccaa: 'Comunidad Valenciana', base: 1000000 }), 90000);
  assert.equal(evalB16({ ccaa: 'Cataluña', base: 700000 }), 71000);
  assert.equal(evalB16({ ccaa: 'Madrid', base: 280000 }), 16800);
});
