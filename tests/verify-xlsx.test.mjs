import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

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
