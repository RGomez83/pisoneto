import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PAGES } from '../src/data/pages.mjs';
import { SITE } from '../src/data/site.mjs';
import { SORTED_CCAA_ENTRIES } from '../src/data/taxes.mjs';

const DIST = path.resolve('dist');

test('Home page renders all 19 CCAA links in strict A-Z order and all 19 regional pages exist', () => {
  const homeHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  let lastIdx = -1;
  for (const [slug, info] of SORTED_CCAA_ENTRIES) {
    const expectedPath = `/comunidades/${slug}/`;
    const regionHtmlPath = path.join(DIST, 'comunidades', slug, 'index.html');
    assert.ok(fs.existsSync(regionHtmlPath), `Missing regional route ${regionHtmlPath}`);
    const matchStr = `href="${expectedPath}" class="region-chip"><strong>${info.name}</strong>`;
    const pos = homeHtml.indexOf(matchStr);
    assert.ok(pos > lastIdx, `Missing or out-of-order CCAA chip on home page: ${info.name}`);
    lastIdx = pos;
  }
});

test('All static HTML routes exist with unique titles, descriptions, canonicals, and valid JSON-LD', () => {
  const seenTitles = new Set();
  const seenCanonicals = new Set();

  for (const page of PAGES) {
    const relDir = page.path === '/' ? '' : page.path.replace(/^\/|\/$/g, '');
    const htmlPath = relDir ? path.join(DIST, relDir, 'index.html') : path.join(DIST, 'index.html');
    assert.ok(fs.existsSync(htmlPath), `Missing built HTML: ${htmlPath}`);

    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.ok(html.includes('<html lang="es">'), `Missing lang="es" in ${htmlPath}`);

    const titleMatch = html.match(/<title>([^<]+)<\/title>/);
    assert.ok(titleMatch, `Missing <title> in ${htmlPath}`);
    assert.ok(!seenTitles.has(titleMatch[1]), `Duplicate <title>: ${titleMatch[1]}`);
    seenTitles.add(titleMatch[1]);

    const descMatch = html.match(/<meta name="description" content="([^"]+)">/);
    assert.ok(descMatch && descMatch[1].length > 50, `Invalid meta description in ${htmlPath}`);

    const canMatch = html.match(/<link rel="canonical" href="([^"]+)">/);
    assert.ok(canMatch, `Missing canonical in ${htmlPath}`);
    assert.ok(!seenCanonicals.has(canMatch[1]), `Duplicate canonical: ${canMatch[1]}`);
    seenCanonicals.add(canMatch[1]);

    const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.ok(ldBlocks.length >= 2, `Expected JSON-LD blocks in ${htmlPath}`);
    if (page.path === '/') {
      assert.ok(!html.includes('"@type":"BreadcrumbList"'), 'Home page must not emit 1-item BreadcrumbList');
    }
    for (const block of ldBlocks) {
      assert.doesNotThrow(() => JSON.parse(block[1]), `Invalid JSON-LD in ${htmlPath}`);
    }

    // Check internal links resolve to known routes or hashed assets/downloads/favicon
    const hrefs = [...html.matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1]);
    for (const href of hrefs) {
      if (
        /^\/assets\/styles\.[a-f0-9]{8}\.css$/.test(href) ||
        href === '/favicon.ico' ||
        href === SITE.templatePath
      ) {
        assert.ok(fs.existsSync(path.join(DIST, href.slice(1))), `Missing asset ${href}`);
      } else {
        const clean = href === '/' ? '' : href.replace(/^\/|\/$/g, '');
        const target = clean ? path.join(DIST, clean, 'index.html') : path.join(DIST, 'index.html');
        assert.ok(fs.existsSync(target), `Broken internal link ${href} in ${htmlPath}`);
      }
    }

    const scriptMatch = html.match(/src="(\/assets\/bundle\.[a-f0-9]{8}\.js)"/);
    assert.ok(scriptMatch, `Missing hashed bundle script in ${htmlPath}`);
    assert.ok(fs.existsSync(path.join(DIST, scriptMatch[1].slice(1))), `Missing asset ${scriptMatch[1]}`);
  }
});

test('Client hashed bundle parses cleanly with zero leftover module syntax and favicon.ico is valid', () => {
  const assetsDir = path.join(DIST, 'assets');
  const bundleFiles = fs.readdirSync(assetsDir).filter((f) => /^bundle\.[a-f0-9]{8}\.js$/.test(f));
  const cssFiles = fs.readdirSync(assetsDir).filter((f) => /^styles\.[a-f0-9]{8}\.css$/.test(f));
  assert.equal(bundleFiles.length, 1, 'Expected exactly one hashed bundle JS in dist/assets');
  assert.equal(cssFiles.length, 1, 'Expected exactly one hashed styles CSS in dist/assets');

  const code = fs.readFileSync(path.join(assetsDir, bundleFiles[0]), 'utf8');
  assert.doesNotThrow(() => new Function(code));
  assert.ok(!/^\s*(?:import|export)\s+/m.test(code), 'Bundle must not contain top-level import/export statements');

  const icoPath = path.join(DIST, 'favicon.ico');
  assert.ok(fs.existsSync(icoPath), 'Missing dist/favicon.ico');
  const icoBuf = fs.readFileSync(icoPath);
  assert.ok(icoBuf.length > 500, 'favicon.ico unexpectedly small');
  assert.equal(icoBuf.readUInt16LE(0), 0);
  assert.equal(icoBuf.readUInt16LE(2), 1);
  assert.equal(icoBuf.readUInt16LE(4), 1);
});

test('Sitemap, robots.txt, _headers, 404.html, and downloadable XLSX exist in dist/', () => {
  const sitemapPath = path.join(DIST, 'sitemap.xml');
  const robotsPath = path.join(DIST, 'robots.txt');
  const headersPath = path.join(DIST, '_headers');
  const cnamePath = path.join(DIST, 'CNAME');
  const xlsxPath = path.join(DIST, 'downloads', SITE.templateFilename);

  assert.ok(fs.existsSync(sitemapPath));
  assert.ok(fs.existsSync(robotsPath));
  assert.ok(fs.existsSync(headersPath));
  assert.ok(fs.existsSync(cnamePath));
  assert.equal(fs.readFileSync(cnamePath, 'utf8').trim(), new URL(SITE.url).hostname);
  assert.ok(fs.existsSync(xlsxPath));
  assert.ok(fs.statSync(xlsxPath).size > 10000);

  const sitemap = fs.readFileSync(sitemapPath, 'utf8');
  for (const page of PAGES) {
    assert.ok(sitemap.includes(page.path), `Sitemap missing ${page.path}`);
  }
  assert.ok(!sitemap.includes('/404.html'), 'Sitemap must exclude 404.html');

  const notFoundPath = path.join(DIST, '404.html');
  assert.ok(fs.existsSync(notFoundPath), 'Missing dist/404.html');
  const notFoundHtml = fs.readFileSync(notFoundPath, 'utf8');
  assert.ok(notFoundHtml.includes('noindex'), '404.html must include noindex robots meta');
});

test('GEO artifacts (llms.txt, llms-full.txt, Dataset JSON-LD), 19 CCAA data tables, ranking comparator, and Print/PDF exist', () => {
  const llmsPath = path.join(DIST, 'llms.txt');
  const llmsFullPath = path.join(DIST, 'llms-full.txt');
  assert.ok(fs.existsSync(llmsPath), 'Missing dist/llms.txt');
  assert.ok(fs.existsSync(llmsFullPath), 'Missing dist/llms-full.txt');

  const llms = fs.readFileSync(llmsPath, 'utf8');
  const llmsFull = fs.readFileSync(llmsFullPath, 'utf8');
  assert.match(llms, /# PisoNeto/);
  assert.match(llms, /llms-full\.txt/);
  assert.match(llmsFull, /RDL 29\/2026/);
  assert.match(llmsFull, /100%/);
  assert.match(llmsFull, /80%/);
  assert.match(llmsFull, /30%/);
  assert.match(llmsFull, /Tramos marginales/);

  for (const [slug, info] of SORTED_CCAA_ENTRIES) {
    assert.ok(llms.includes(info.name), `llms.txt missing ${info.name}`);
    assert.ok(llmsFull.includes(info.name), `llms-full.txt missing ${info.name}`);

    const regionHtml = fs.readFileSync(path.join(DIST, 'comunidades', slug, 'index.html'), 'utf8');
    assert.ok(regionHtml.includes('Tabla de gastos estimados de compra en'), `Missing Data Moat price table in ${slug}`);
    assert.ok(regionHtml.includes('Fuentes normativas oficiales'), `Missing official sources in ${slug}`);
  }

  const rankingHtml = fs.readFileSync(
    path.join(DIST, 'comparativas', 'itp-por-comunidad-autonoma', 'index.html'),
    'utf8'
  );
  assert.ok(rankingHtml.includes('"@type":"Dataset"'), 'Ranking page must emit Dataset JSON-LD');
  assert.ok(rankingHtml.includes('"license":"https://creativecommons.org/licenses/by/4.0/"'), 'Dataset JSON-LD must include license');
  assert.ok(rankingHtml.includes(`"dateModified":"${SITE.dataUpdatedAt}"`), 'Missing dateModified in JSON-LD');
  assert.ok(rankingHtml.includes('id="ccaa-ranking-body"'));
  assert.ok(rankingHtml.includes('id="print-pdf-btn"'));

  for (const calcPath of [
    ['gastos-compra-vivienda', 'index.html'],
    ['rentabilidad-alquiler', 'index.html'],
    ['simulador-hipoteca', 'index.html'],
    ['esfuerzo-hipotecario', 'index.html'],
  ]) {
    const html = fs.readFileSync(path.join(DIST, ...calcPath), 'utf8');
    assert.ok(html.includes('id="print-pdf-btn"'), `Missing Print/PDF button in ${calcPath.join('/')}`);
    assert.ok(html.includes('print-brand-footer'), `Missing print brand footer in ${calcPath.join('/')}`);
  }

  const assetsDir = path.join(DIST, 'assets');
  const cssFile = fs.readdirSync(assetsDir).find((f) => /^styles\.[a-f0-9]{8}\.css$/.test(f));
  const css = fs.readFileSync(path.join(assetsDir, cssFile), 'utf8');
  assert.match(css, /@media print/);
});
