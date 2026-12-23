import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE } from '../src/data/site.mjs';
import { PAGES } from '../src/data/pages.mjs';
import { IRPF_REDUCTIONS, SORTED_CCAA_ENTRIES } from '../src/data/taxes.mjs';
import { calculatePurchaseCosts } from '../src/lib/calculators.mjs';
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

function buildLlmsTxt() {
  const ccaaLinks = SORTED_CCAA_ENTRIES.map(
    ([slug, info]) =>
      `- [${info.name} (${info.itpDisplay} ITP · ${info.newBuildTaxName} ${info.newBuildTaxRate}% · AJD ${info.ajdRate.toString().replace('.', ',')}%)](${SITE.url}/comunidades/${slug}/)`
  ).join('\n');

  return `# ${SITE.name}

> Calculadoras gratuitas de inversión inmobiliaria, impuestos de compraventa (ITP, IVA/IGIC/IPSI y AJD en las 17 Comunidades Autónomas, Ceuta y Melilla), rentabilidad neta de alquiler con IRPF 2026 (RDL 29/2026), simulador de hipoteca y plantilla Excel sin macros para España. 100% local en el navegador, sin registro y sin anuncios.

Actualización de datos fiscales: ${SITE.dataUpdatedAt}
Documentación completa y tabla fiscal íntegra para modelos de IA: ${SITE.url}/llms-full.txt

## Calculadoras principales
- [Calculadora de Gastos de Compra + ITP, IVA y AJD por CCAA](${SITE.url}/gastos-compra-vivienda/): Desglose fiscal en las 19 autonomías, valor de referencia de Catastro, notaría, registro, gestoría y tasación (Ley 5/2019).
- [Calculadora de Rentabilidad de Alquiler e IRPF (Tradicional y Habitaciones)](${SITE.url}/rentabilidad-alquiler/): Rentabilidad bruta, neta pre/post-IRPF, cashflow mensual, ROCE, precio máximo de oferta, comparativa 0% vs 50% en habitaciones y escala RDL 29/2026 (0%-100%).
- [Simulador de Hipoteca Fija, Mixta y Variable](${SITE.url}/simulador-hipoteca/): Sistema francés, cuadro anual a 30 años y ahorro por amortización anticipada (reducir plazo vs cuota).
- [Calculadora de Esfuerzo Hipotecario y Entrada](${SITE.url}/esfuerzo-hipotecario/): Precio máximo de vivienda limitado por ratio de endeudamiento vs ahorros + impuestos regionales.

## Comparativas y recursos
- [Ranking de ITP e impuestos en los 19 territorios (17 comunidades y 2 ciudades autónomas, 2026)](${SITE.url}/comparativas/itp-por-comunidad-autonoma/): Comparador interactivo y tabla ordenada a tipo general según precio.
- [Hipoteca Fija vs Mixta vs Variable](${SITE.url}/comparativas/hipoteca-fija-vs-mixta-vs-variable/)
- [Alquiler Tradicional vs Alquiler por Habitaciones](${SITE.url}/comparativas/alquiler-tradicional-vs-habitaciones/)
- [Herramientas para Propietarios e Inversores](${SITE.url}/comparativas/mejores-herramientas-propietarios/)
- [Plantilla Excel / Google Sheets Gratuita (.xlsx, 5 pestañas sin macros)](${SITE.url}/plantillas/excel-inversion-inmobiliaria/)
- [Sobre Nosotros y Metodología Fiscal](${SITE.url}/sobre-nosotros/)
- [Política de Privacidad](${SITE.url}/politica-de-privacidad/)

## Guías fiscales por Comunidad y Ciudad Autónoma (2026)
${ccaaLinks}
`;
}

function buildLlmsFullTxt() {
  const eur = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });
  const taxTable = SORTED_CCAA_ENTRIES.map(([slug, info]) => {
    const sample250 = calculatePurchaseCosts({
      ccaa: slug,
      propertyType: 'segunda-mano',
      buyerProfile: 'general',
      price: 250000,
      hasMortgage: true,
      mortgageLtvPct: 80,
    });
    const modeNote =
      info.itpBrackets.length === 1
        ? 'Tipo único'
        : info.itpMode === 'threshold'
          ? 'Umbral (toda la base)'
          : 'Tramos marginales';
    const srcLink = info.officialSource ? info.officialSource.url : `${SITE.url}/comunidades/${slug}/`;
    return `| ${info.name} | ${info.itpDisplay} | ${modeNote} | ${info.itpReducedRate.toString().replace('.', ',')}%${info.itpReducedMaxPrice ? ` (≤${eur.format(info.itpReducedMaxPrice)} €)` : ''} | ${info.newBuildTaxName} ${info.newBuildTaxRate}% | ${info.ajdRate.toString().replace('.', ',')}% | ${eur.format(Math.round(sample250.primaryTaxAmount))} € | ${eur.format(Math.round(sample250.totalPurchaseExpenses))} € | ${srcLink} |`;
  }).join('\n');

  const bracketDetails = SORTED_CCAA_ENTRIES.filter(([, info]) => info.itpBrackets.length > 1)
    .map(([, info]) => {
      const mode = info.itpMode === 'threshold' ? 'umbral sobre toda la base (revisar posible ajuste art. 56.3 LGT cerca del salto)' : 'tramos marginales progresivos';
      let prev = 0;
      const parts = info.itpBrackets.map((b) => {
        const label = b.upTo === Infinity ? `>${eur.format(prev)} €` : `${eur.format(prev)}–${eur.format(b.upTo)} €`;
        prev = b.upTo;
        return `${label}: ${b.rate.toString().replace('.', ',')}%`;
      });
      return `- **${info.name}** (${mode}): ${parts.join(' | ')}. ${info.notes}`;
    })
    .join('\n');

  const irpfLines = IRPF_REDUCTIONS.map((r) => `- **${r.value}%** (${r.group}): ${r.label}`).join('\n');

  return `# ${SITE.name} — Referencia Fiscal y Metodología Completa (España 2026)

Fuente oficial del sitio: ${SITE.url}
Última actualización de datos: ${SITE.dataUpdatedAt}
Acceso: Herramienta web gratuita y abierta sin registro (uso informativo; verificar siempre en la normativa autonómica o estatal vigente).

## 1. Tabla completa de ITP, IVA/IGIC/IPSI y AJD en los 19 territorios (17 comunidades y 2 ciudades autónomas, 2026)

Ejemplo calculado para vivienda de 2.ª mano de 250.000 € (tipo general, hipoteca 80%, notaría/registro/gestoría/tasación Ley 5/2019):

| Territorio | ITP General | Regla | ITP Reducido ref. | Obra Nueva | AJD | ITP en 250k € | Gastos est. 250k € | Fuente oficial |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
${taxTable}

Notas sobre escalas reducidas especiales:
- **Cantabria**: vivienda habitual elegible al 7% hasta 300.000 € y 9% sobre el exceso.
- **Comunidad Valenciana**: jóvenes menores de 35 años en primera vivienda habitual elegible al 6% hasta 180.000 € y 8% si supera 180.000 €.

## 2. Detalle de escalas generales por tramos y umbrales (2026)

${bracketDetails}

## 3. Reglas clave de compraventa e hipoteca en España

- **Base imponible ITP y AJD**: Mayor importe entre precio escriturado y valor de referencia del Catastro (el IVA/IGIC/IPSI en obra nueva se calcula sobre el precio de venta, mientras el AJD usa la base imponible máxima).
- **Reparto de gastos hipotecarios (Ley 5/2019)**: Notaría, Registro, Gestoría y AJD de la escritura de préstamo hipotecario los asume el banco. El comprador paga tasación homologada y los gastos de escritura de compraventa.
- **Amortización hipotecaria**: Sistema francés de cuota constante: \`Cuota = P * [r * (1+r)^n] / [(1+r)^n - 1]\` si \`r > 0\`, o \`Cuota = P / n\` si \`r = 0\`. El suelo legal del 0% en hipotecas variables aplica al tipo resultante \`max(0, Euríbor + diferencial)\` (art. 21 Ley 5/2019).

## 4. Reducciones de IRPF en alquiler de vivienda (art. 23.2 LIRPF y RDL 29/2026)

- Existen tres regímenes según la fecha de firma del contrato: contratos anteriores al 26/05/2023 (60% transitorio), contratos firmados entre 26/05/2023 y 30/11/2026 (50%/60%/70%/90%), y contratos celebrados desde el 01/12/2026 sujetos al RDL 29/2026 (BOE-A-2026-20823, escala del 15% al 100%).
- Los gastos fijos anuales (comunidad, IBI, seguros, intereses) y la amortización fiscal estimada del 3% sobre construcción (art. 23.1.b LIRPF / art. 14 RIRPF) se prorratean por los meses efectivamente alquilados (\`meses / 12\`).
- La provisión/reserva de mantenimiento reduce el cashflow pero no es deducible en IRPF hasta que existe factura de reparación pagada.
- En alquiler por habitaciones solo aplica reducción si los contratos son de vivienda habitual bajo LAU (no temporada ni turístico).

Escala de reducciones soportada:
${irpfLines}
`;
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
  fs.writeFileSync(path.join(DIST, 'llms.txt'), buildLlmsTxt(), 'utf8');
  fs.writeFileSync(path.join(DIST, 'llms-full.txt'), buildLlmsFullTxt(), 'utf8');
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
