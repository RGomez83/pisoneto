import { SITE } from '../data/site.mjs';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildJsonLd(page) {
  if (page.noindex) return '';
  const canonical = `${SITE.url}${page.path}`;
  const appType =
    page.calculator === 'template'
      ? 'SoftwareApplication'
      : page.calculator === 'static' || page.calculator === 'comparison'
        ? 'WebPage'
        : 'WebApplication';

  const primarySchema =
    appType === 'WebPage'
      ? {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: page.h1,
          url: canonical,
          description: page.description,
          inLanguage: 'es-ES',
          dateModified: SITE.dataUpdatedAt,
          publisher: {
            '@type': 'Organization',
            name: SITE.name,
            url: SITE.url,
          },
        }
      : {
          '@context': 'https://schema.org',
          '@type': appType,
          name: page.h1,
          url: canonical,
          description: page.description,
          inLanguage: 'es-ES',
          dateModified: SITE.dataUpdatedAt,
          applicationCategory: 'FinanceApplication',
          operatingSystem: 'Any (Web Browser)',
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'EUR',
          },
          publisher: {
            '@type': 'Organization',
            name: SITE.name,
            url: SITE.url,
          },
        };

  const graphs = [primarySchema];

  if (page.path !== '/') {
    graphs.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Inicio',
          item: `${SITE.url}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: page.h1,
          item: canonical,
        },
      ],
    });
  }

  if (
    page.path === '/' ||
    page.path === '/gastos-compra-vivienda/' ||
    page.path === '/comparativas/itp-por-comunidad-autonoma/'
  ) {
    graphs.push({
      '@context': 'https://schema.org',
      '@type': 'Dataset',
      '@id': `${SITE.url}/comparativas/itp-por-comunidad-autonoma/#dataset`,
      name: 'Impuestos de compraventa de vivienda en España 2026 (ITP, IVA, IGIC, IPSI y AJD por Comunidad Autónoma)',
      description:
        'Base de datos fiscal 2026 con los tipos generales, escalas progresivas por tramos, umbrales sobre base completa, tipos reducidos orientativos y AJD de las 17 Comunidades Autónomas, Ceuta y Melilla.',
      url: `${SITE.url}/comparativas/itp-por-comunidad-autonoma/`,
      inLanguage: 'es-ES',
      spatialCoverage: 'España',
      temporalCoverage: '2026',
      dateModified: SITE.dataUpdatedAt,
      license: 'https://creativecommons.org/licenses/by/4.0/',
      isAccessibleForFree: true,
      creator: {
        '@type': 'Organization',
        name: SITE.name,
        url: SITE.url,
      },
    });
  }

  if (page.faqs && page.faqs.length > 0) {
    graphs.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: page.faqs.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    });
  }

  return graphs
    .map((obj) => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`)
    .join('\n  ');
}

const FAVICON_SVG = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#1E3A8A"/><path d="M6 17l10-8 10 8" stroke="#34D399" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M10 15.5V24h12v-8.5" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M14 24v-5h4v5" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`
);

export function renderLayout(page, bodyHtml, assets = { cssPath: '/assets/styles.css', jsPath: '/assets/bundle.js' }) {
  const canonical = `${SITE.url}${page.path}`;
  const navHtml = SITE.navLinks
    .map((item) => {
      const isCurrent = item.href === page.path;
      const active = isCurrent ? ' aria-current="page" class="nav-link is-active"' : ' class="nav-link"';
      return `<a href="${escapeHtml(item.href)}"${active}>${escapeHtml(item.label)}</a>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(page.title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}">
  ${page.noindex ? '<meta name="robots" content="noindex, follow">' : `<link rel="canonical" href="${escapeHtml(canonical)}">`}
  <meta property="og:type" content="website">
  <meta property="og:locale" content="es_ES">
  <meta property="og:site_name" content="${escapeHtml(SITE.name)}">
  <meta property="og:title" content="${escapeHtml(page.title)}">
  <meta property="og:description" content="${escapeHtml(page.description)}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${escapeHtml(page.title)}">
  <meta name="twitter:description" content="${escapeHtml(page.description)}">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${FAVICON_SVG}">
  <link rel="stylesheet" href="${escapeHtml(assets.cssPath)}">
  ${buildJsonLd(page)}
  <script>
    (function(){try{var t=localStorage.getItem('pn_theme');if(t==='dark'||(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.setAttribute('data-theme','dark');}}catch(e){}})();
  </script>
</head>
<body data-calculator="${escapeHtml(page.calculator)}"${page.defaultCcaa ? ` data-default-ccaa="${escapeHtml(page.defaultCcaa)}"` : ''}>
  <a class="skip-link" href="#main-content">Saltar al contenido principal</a>
  <header class="site-header">
    <div class="container header-inner">
      <a href="/" class="brand" aria-label="${escapeHtml(SITE.name)} Inicio">
        <span class="brand-mark" aria-hidden="true">P</span>
        <span class="brand-text">
          <strong>${escapeHtml(SITE.name)}</strong>
          <span>${escapeHtml(SITE.tagline)}</span>
        </span>
      </a>
      <nav class="main-nav" id="main-nav" aria-label="Navegación principal">
        ${navHtml}
      </nav>
      <div class="header-actions">
        <button type="button" class="icon-btn" id="theme-toggle" aria-label="Cambiar modo claro u oscuro" title="Cambiar tema claro/oscuro">
          <span class="theme-icon-light" aria-hidden="true">☾</span>
          <span class="theme-icon-dark" aria-hidden="true">☀</span>
        </button>
        <button type="button" class="icon-btn mobile-menu-btn" id="mobile-menu-btn" aria-expanded="false" aria-controls="main-nav" aria-label="Abrir menú de navegación">
          ☰
        </button>
      </div>
    </div>
  </header>

  <main id="main-content" class="container main-content">
    ${bodyHtml}
  </main>

  <footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-brand">
        <a href="/" class="brand">
          <span class="brand-mark" aria-hidden="true">P</span>
          <span class="brand-text">
            <strong>${escapeHtml(SITE.name)}</strong>
            <span>Hub Inmobiliario España</span>
          </span>
        </a>
        <p class="muted">Calculadoras financieras y fiscales gratuitas para comprar o invertir en vivienda en España. Todos los cálculos se ejecutan en tu navegador sin registro.</p>
        <p class="phase-badge">Calculadoras gratuitas · Sin registro · Datos fiscales actualizados diciembre 2026</p>
      </div>
      <div>
        <h3>Calculadoras</h3>
        <ul class="footer-links">
          ${SITE.footerLinks.calculators.map((l) => `<li><a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a></li>`).join('')}
        </ul>
      </div>
      <div>
        <h3>Comunidades</h3>
        <ul class="footer-links">
          ${SITE.footerLinks.regions.map((l) => `<li><a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a></li>`).join('')}
        </ul>
      </div>
      <div>
        <h3>Comparativas y Legal</h3>
        <ul class="footer-links">
          ${SITE.footerLinks.comparisons.map((l) => `<li><a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a></li>`).join('')}
          ${SITE.footerLinks.tools.map((l) => `<li><a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a></li>`).join('')}
        </ul>
      </div>
    </div>
    <!-- PHASE 2 HOOK: Espacios reservados para checkout de plantilla pro y colaboraciones reguladas en Fase 2 -->
    <div class="container footer-bottom">
      <p>Aviso informativo: Los cálculos reflejan los tipos impositivos generales publicados y reglas vigentes en España a título orientativo. Confirma siempre tu caso particular con tu notaría, asesor fiscal o entidad bancaria.</p>
    </div>
  </footer>

  <div id="toast" class="toast" role="status" aria-live="polite"></div>
  <script defer src="${escapeHtml(assets.jsPath)}"></script>
</body>
</html>
`;
}
