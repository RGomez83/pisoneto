import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { buildExtension } from '../scripts/build-extension.mjs';

const ROOT = path.resolve('.');
const EXT_DIST = path.join(ROOT, 'extension', 'dist');
const EXT_STORE = path.join(ROOT, 'extension', 'store');
const EXT_ZIP = path.join(ROOT, 'extension', 'pisoneto-extension.zip');

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngHeader(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.ok(buf.length > 32, `PNG too small: ${filePath}`);
  assert.ok(buf.subarray(0, 8).equals(PNG_SIG), `Invalid PNG signature: ${filePath}`);
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25],
  };
}

function parseZipEntries(zipBuf) {
  const entries = new Map();
  let pos = 0;
  while (pos + 4 <= zipBuf.length && zipBuf.readUInt32LE(pos) === 0x04034b50) {
    const compMethod = zipBuf.readUInt16LE(pos + 8);
    const compSize = zipBuf.readUInt32LE(pos + 18);
    const uncompSize = zipBuf.readUInt32LE(pos + 22);
    const nameLen = zipBuf.readUInt16LE(pos + 26);
    const extraLen = zipBuf.readUInt16LE(pos + 28);
    const name = zipBuf.subarray(pos + 30, pos + 30 + nameLen).toString('utf8');
    const dataStart = pos + 30 + nameLen + extraLen;
    const compData = zipBuf.subarray(dataStart, dataStart + compSize);
    const raw = compMethod === 8 ? zlib.inflateRawSync(compData) : compData;
    assert.equal(raw.length, uncompSize, `Uncompressed size mismatch for ${name}`);
    entries.set(name, raw);
    pos = dataStart + compSize;
  }
  return entries;
}

test('Extension build produces valid MV3 manifest, JS bundle, PNG assets, and ZIP archive', () => {
  const stats = buildExtension();
  assert.equal(stats.filesPacked, 9);
  assert.ok(stats.bundleBytes > 15000);
  assert.ok(stats.zipBytes > 5000);

  // 1. Manifest V3 strict privacy & store limit validation
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT_DIST, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.name.length <= 75, `Name too long (${manifest.name.length} > 75)`);
  assert.ok(manifest.description.length <= 132, `Description too long (${manifest.description.length} > 132)`);
  assert.doesNotMatch(manifest.name, /idealista|fotocasa|habitaclia/i, 'Must not include third-party trademarks in title');
  assert.deepEqual(manifest.permissions, ['sidePanel', 'storage']);
  assert.equal(manifest.host_permissions, undefined, 'Must not request host_permissions');
  assert.equal(manifest.side_panel?.default_path, 'sidepanel.html');
  assert.equal(manifest.background?.service_worker, 'background.js');
  assert.equal(manifest.homepage_url, 'https://pisoneto.com/');

  // 2. Bundled JS parses cleanly, has zero ES module syntax, and uses shared engines with zero tab scraping
  const bundle = fs.readFileSync(path.join(EXT_DIST, 'bundle.js'), 'utf8');
  assert.doesNotMatch(bundle, /^\s*(?:import|export)\s+/m);
  assert.doesNotThrow(() => new Function(bundle));
  assert.match(bundle, /SORTED_CCAA_ENTRIES/);
  assert.match(bundle, /calculatePurchaseCosts/);
  assert.match(bundle, /calculateRentalYield/);
  assert.match(bundle, /monthlyAnnuityPayment/);
  assert.doesNotMatch(bundle, /chrome\.tabs|chrome\.scripting|fetch\(/);
  assert.match(bundle, /https:\/\/pisoneto\.com\/gastos-compra-vivienda\/#/);
  assert.match(bundle, /https:\/\/pisoneto\.com\/rentabilidad-alquiler\/#/);
  assert.match(bundle, /otherAnnual:\s*'0'/);
  assert.match(bundle, /buildingValueRatio:\s*'70'/);

  // 3. Icons and promotional tile PNG dimensions
  for (const size of [16, 32, 48, 128]) {
    const hdr = readPngHeader(path.join(EXT_DIST, 'icons', `icon${size}.png`));
    assert.equal(hdr.width, size);
    assert.equal(hdr.height, size);
  }
  const storeIcon = readPngHeader(path.join(EXT_STORE, 'icon-128x128.png'));
  assert.equal(storeIcon.width, 128);
  assert.equal(storeIcon.height, 128);

  const promo = readPngHeader(path.join(EXT_STORE, 'promo-440x280.png'));
  assert.equal(promo.width, 440);
  assert.equal(promo.height, 280);

  const shot = readPngHeader(path.join(EXT_STORE, 'screenshot-1280x800.png'));
  assert.equal(shot.width, 1280);
  assert.equal(shot.height, 800);

  // 4. ZIP integrity & root-relative paths
  const zipBuf = fs.readFileSync(EXT_ZIP);
  const entries = parseZipEntries(zipBuf);
  const expectedFiles = [
    'manifest.json',
    'background.js',
    'sidepanel.html',
    'sidepanel.css',
    'bundle.js',
    'icons/icon16.png',
    'icons/icon32.png',
    'icons/icon48.png',
    'icons/icon128.png',
  ];
  assert.equal(entries.size, expectedFiles.length);
  for (const name of expectedFiles) {
    assert.ok(entries.has(name), `Missing entry in extension ZIP: ${name}`);
    assert.ok(entries.get(name).length > 0, `Empty entry in extension ZIP: ${name}`);
  }

  // 5. Store listing documentation exists
  const listing = fs.readFileSync(path.join(EXT_STORE, 'STORE_LISTING.md'), 'utf8');
  assert.match(listing, /Chrome Web Store/);
  assert.match(listing, /Microsoft Edge Add-ons/);
  assert.match(listing, /https:\/\/pisoneto\.com\/politica-de-privacidad\//);
});

test('Website privacy policy includes Chrome & Edge extension disclosure and #hash hydration', () => {
  const privacyHtml = fs.readFileSync(path.join(ROOT, 'dist', 'politica-de-privacidad', 'index.html'), 'utf8');
  assert.match(privacyHtml, /Extensión de navegador PisoNeto/i);
  assert.match(privacyHtml, /chrome\.storage\.local/);
  assert.match(privacyHtml, /sidePanel/);
  assert.match(privacyHtml, /#hash/);
});
