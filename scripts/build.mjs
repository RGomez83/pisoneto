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
  Cache-Control: public, max-age=3600

/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
`;
}

export function buildSite() {
  const start = Date.now();

  if (!fs.existsSync(TEMPLATE_XLSX)) {
    buildWorkbook();
  }

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });
  fs.mkdirSync(path.join(DIST, 'downloads'), { recursive: true });

  for (const page of PAGES) {
    const html = renderLayout(page, renderPageBody(page));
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
  fs.writeFileSync(path.join(DIST, '404.html'), renderLayout(notFoundPage, renderNotFoundPage()), 'utf8');

  const css = fs.readFileSync(path.join(ROOT, 'src', 'assets', 'styles.css'), 'utf8');
  fs.writeFileSync(path.join(DIST, 'assets', 'styles.css'), css, 'utf8');

  const bundle = buildBundle();
  fs.writeFileSync(path.join(DIST, 'assets', 'bundle.js'), bundle, 'utf8');

  fs.copyFileSync(TEMPLATE_XLSX, path.join(DIST, 'downloads', SITE.templateFilename));

  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), buildSitemap(), 'utf8');
  fs.writeFileSync(path.join(DIST, 'robots.txt'), buildRobots(), 'utf8');
  fs.writeFileSync(path.join(DIST, '_headers'), buildCloudflareHeaders(), 'utf8');

  const elapsedMs = Date.now() - start;
  return {
    pagesBuilt: PAGES.length,
    cssBytes: Buffer.byteLength(css),
    bundleBytes: Buffer.byteLength(bundle),
    elapsedMs,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const stats = buildSite();
  console.log(
    `Built ${stats.pagesBuilt} static HTML pages into dist/ (styles.css: ${stats.cssBytes} B, bundle.js: ${stats.bundleBytes} B) in ${stats.elapsedMs} ms.`
  );
}
