import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE } from '../src/data/site.mjs';
import { PAGES } from '../src/data/pages.mjs';
import { renderLayout } from '../src/templates/layout.mjs';
import { renderPageBody, renderNotFoundPage } from '../src/templates/pages.mjs';
import { buildWorkbook } from './generate-template.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const TEMPLATE_XLSX = path.join(ROOT, 'templates', SITE.templateFilename);

function stripModuleSyntax(source) {
  return source
    .replace(/^\s*import\s+[\s\S]*?\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+(?=(?:function|const|let|var|class)\b)/gm, '');
}

function buildBundle() {
  const parts = [
    path.join(ROOT, 'src', 'data', 'taxes.mjs'),
    path.join(ROOT, 'src', 'lib', 'calculators.mjs'),
    path.join(ROOT, 'src', 'assets', 'app.js'),
    path.join(ROOT, 'src', 'assets', 'calculators-ui.js'),
  ];

  const combined = parts
    .map((filePath) => {
      const rel = path.relative(ROOT, filePath).replace(/\\/g, '/');
      const code = stripModuleSyntax(fs.readFileSync(filePath, 'utf8'));
      return `/* --- ${rel} --- */\n${code.trim()}`;
    })
    .join('\n\n');

  const bundle = `(function () {\n'use strict';\n\n${combined}\n\n})();\n`;
  new Function(bundle);
  return bundle;
}

function buildSitemap() {
  const today = new Date().toISOString().slice(0, 10);
  const urls = PAGES.map((p) => {
    const priority = p.path === '/' ? '1.0' : p.calculator === 'purchase' || p.calculator === 'rental' ? '0.9' : '0.8';
    return `  <url>\n    <loc>${SITE.url}${p.path}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${priority}</priority>\n  </url>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

function buildRobots() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE.url}/sitemap.xml\n`;
}

function buildCloudflareHeaders() {
  return `/assets/*
  Cache-Control: public, max-age=31536000, immutable

/downloads/*
  Cache-Control: public, max-age=300

/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
`;
}

function shortHash(content) {
  return crypto.createHash('sha256').update(content).digest('hex').slice(0, 8);
}

function buildFaviconIco() {
  const w = 16;
  const h = 16;
  const dibSize = 40;
  const xorSize = w * h * 4;
  const andSize = h * 4;
  const imageSize = dibSize + xorSize + andSize;

  const buf = Buffer.alloc(6 + 16 + imageSize);
  // ICONDIR
  buf.writeUInt16LE(0, 0);
  buf.writeUInt16LE(1, 2);
  buf.writeUInt16LE(1, 4);
  // ICONDIRENTRY
  buf.writeUInt8(w, 6);
  buf.writeUInt8(h, 7);
  buf.writeUInt8(0, 8);
  buf.writeUInt8(0, 9);
  buf.writeUInt16LE(1, 10);
  buf.writeUInt16LE(32, 12);
  buf.writeUInt32LE(imageSize, 14);
  buf.writeUInt32LE(22, 18);
  // BITMAPINFOHEADER
  let o = 22;
  buf.writeUInt32LE(dibSize, o);
  buf.writeInt32LE(w, o + 4);
  buf.writeInt32LE(h * 2, o + 8);
  buf.writeUInt16LE(1, o + 12);
  buf.writeUInt16LE(32, o + 14);
  buf.writeUInt32LE(0, o + 16);
  buf.writeUInt32LE(xorSize + andSize, o + 20);

  // Draw 16x16 navy badge with emerald roof + white house (bottom-up BGRA)
  const pxStart = o + dibSize;
  for (let yTop = 0; yTop < h; yTop++) {
    const yBot = h - 1 - yTop;
    for (let x = 0; x < w; x++) {
      const idx = pxStart + (yBot * w + x) * 4;
      const isCorner =
        (x === 0 || x === w - 1) && (yTop === 0 || yTop === h - 1);
      if (isCorner) {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
        continue;
      }

      // Default Navy #1E3A8A (BGRA: 8A, 3A, 1E, FF)
      let b = 0x8a;
      let g = 0x3a;
      let r = 0x1e;
      const a = 0xff;

      // Emerald roof triangle outline (yTop 3..7)
      const dx = Math.abs(x - 7.5);
      if (yTop >= 3 && yTop <= 7 && Math.abs(dx - (yTop - 2.5)) <= 1.1) {
        b = 0x99;
        g = 0xd3;
        r = 0x34;
      } else if (yTop >= 8 && yTop <= 12 && (x === 4 || x === 11 || yTop === 12) && x >= 4 && x <= 11) {
        b = 0xff;
        g = 0xff;
        r = 0xff;
      }

      buf[idx] = b;
      buf[idx + 1] = g;
      buf[idx + 2] = r;
      buf[idx + 3] = a;
    }
  }
  return buf;
}

export function buildSite() {
  const start = Date.now();

  if (!fs.existsSync(TEMPLATE_XLSX)) {
    buildWorkbook();
  }

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });
  fs.mkdirSync(path.join(DIST, 'downloads'), { recursive: true });

  const css = fs.readFileSync(path.join(ROOT, 'src', 'assets', 'styles.css'), 'utf8');
  const cssFilename = `styles.${shortHash(css)}.css`;
  fs.writeFileSync(path.join(DIST, 'assets', cssFilename), css, 'utf8');

  const bundle = buildBundle();
  const jsFilename = `bundle.${shortHash(bundle)}.js`;
  fs.writeFileSync(path.join(DIST, 'assets', jsFilename), bundle, 'utf8');

  const assets = {
    cssPath: `/assets/${cssFilename}`,
    jsPath: `/assets/${jsFilename}`,
  };

  for (const page of PAGES) {
    const html = renderLayout(page, renderPageBody(page), assets);
    const relDir = page.path === '/' ? '' : page.path.replace(/^\/|\/$/g, '');
    const outDir = relDir ? path.join(DIST, relDir) : DIST;
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
  }

  const notFoundPage = {
    id: '404',
    path: '/404.html',
    calculator: 'static',
    noindex: true,
    title: `Página no encontrada | ${SITE.name}`,
    description: `La página solicitada en ${SITE.name} no se encuentra disponible.`,
    h1: 'Página no encontrada',
  };
  fs.writeFileSync(path.join(DIST, '404.html'), renderLayout(notFoundPage, renderNotFoundPage(), assets), 'utf8');

  fs.writeFileSync(path.join(DIST, 'favicon.ico'), buildFaviconIco());
  fs.copyFileSync(TEMPLATE_XLSX, path.join(DIST, 'downloads', SITE.templateFilename));

  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), buildSitemap(), 'utf8');
  fs.writeFileSync(path.join(DIST, 'robots.txt'), buildRobots(), 'utf8');
  fs.writeFileSync(path.join(DIST, '_headers'), buildCloudflareHeaders(), 'utf8');
  fs.writeFileSync(path.join(DIST, 'CNAME'), `${new URL(SITE.url).hostname}\n`, 'utf8');

  const elapsedMs = Date.now() - start;
  return {
    pagesBuilt: PAGES.length,
    cssFilename,
    jsFilename,
    cssBytes: Buffer.byteLength(css),
    bundleBytes: Buffer.byteLength(bundle),
    elapsedMs,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const stats = buildSite();
  console.log(
    `Built ${stats.pagesBuilt} static HTML pages into dist/ (${stats.cssFilename}: ${stats.cssBytes} B, ${stats.jsFilename}: ${stats.bundleBytes} B) in ${stats.elapsedMs} ms.`
  );
}
