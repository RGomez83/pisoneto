import { SITE } from '../data/site.mjs';
import { CCAA_TAXES, IRPF_MARGINAL_BRACKETS, IRPF_REDUCTIONS, MORTGAGE_PRESETS, PURCHASE_PRESETS, RENTAL_PRESETS, SORTED_CCAA_ENTRIES } from '../data/taxes.mjs';
import { calculatePurchaseCosts } from '../lib/calculators.mjs';
import { escapeHtml } from './layout.mjs';

const STATIC_EUR = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });

function fmtEurStatic(val) {
  return `${STATIC_EUR.format(Math.round(Number(val) || 0))} €`;
}

function fmtPctStatic(val, decimals = 1) {
  return `${(Number(val) || 0).toFixed(decimals).replace('.', ',')}%`;
}

function renderPrintBrandFooter() {
  return `<div class="print-brand-footer"><strong>PisoNeto</strong> · Simulación orientativa generada con <strong>${escapeHtml(SITE.url)}</strong> (Fiscalidad España 2026 · 100% local y sin registro).</div>`;
}

function renderRegionalDataMoat(slug, region) {
  const hasHighTier =
    region.itpBrackets.some((b) => b.upTo >= 600000 && b.upTo !== Infinity) ||
    Boolean(region.ajdThreshold);
  const samplePrices = hasHighTier ? [150000, 250000, 400000, 600000, 1100000] : [150000, 250000, 400000, 600000];

  const priceRows = samplePrices
    .map((price) => {
      const used = calculatePurchaseCosts({
        ccaa: slug,
        propertyType: 'segunda-mano',
        buyerProfile: 'general',
        price,
        hasMortgage: true,
        mortgageLtvPct: 80,
      });
      const fresh = calculatePurchaseCosts({
        ccaa: slug,
        propertyType: 'obra-nueva',
        buyerProfile: 'general',
        price,
        hasMortgage: true,
        mortgageLtvPct: 80,
      });
      return `
        <tr>
          <td class="tabular"><strong>${fmtEurStatic(price)}</strong></td>
          <td class="tabular">${fmtEurStatic(used.primaryTaxAmount)} (${fmtPctStatic(used.primaryEffectiveRate, 2)})</td>
          <td class="tabular">${fmtEurStatic(used.totalPurchaseExpenses)} (${fmtPctStatic(used.expensePctOverPrice)})</td>
          <td class="tabular">${fmtEurStatic(fresh.totalTaxes)} (${escapeHtml(region.newBuildTaxName)} + AJD)</td>
          <td class="tabular">${fmtEurStatic(used.cashRequired)}</td>
        </tr>`;
    })
    .join('');

  let bracketsHtml = '';
  if (region.itpBrackets.length > 1) {
    const isThreshold = region.itpMode === 'threshold';
    let prev = 0;
    const bRows = region.itpBrackets
      .map((b) => {
        const rangeLabel =
          b.upTo === Infinity
            ? `Más de ${fmtEurStatic(prev)}`
            : prev === 0
              ? `Hasta ${fmtEurStatic(b.upTo)}`
              : `De ${fmtEurStatic(prev)} a ${fmtEurStatic(b.upTo)}`;
        prev = b.upTo;
        return `
          <tr>
            <td>${escapeHtml(rangeLabel)}</td>
            <td class="tabular"><strong>${fmtPctStatic(b.rate, 2)}</strong></td>
            <td>${isThreshold ? 'Sobre toda la base imponible (umbral)' : 'Progresivo marginal sobre el tramo'}</td>
          </tr>`;
      })
      .join('');

    bracketsHtml = `
  <section class="content-card">
    <h2>Escala oficial de ITP en ${escapeHtml(region.name)} (2026)</h2>
    <p class="muted">${escapeHtml(region.notes)}</p>
    <div class="table-scroll">
      <table class="data-table">
        <thead>
          <tr>
            <th>Tramo / Base imponible</th>
            <th>Tipo general ITP</th>
            <th>Regla de aplicación</th>
          </tr>
        </thead>
        <tbody>${bRows}</tbody>
      </table>
    </div>
  </section>`;
  }

  return `
  <section class="content-card">
    <h2>Tabla de gastos estimados de compra en ${escapeHtml(region.name)} por precio (2026)</h2>
    <p class="muted">Simulación orientativa a tipo general con hipoteca al 80% (incluye notaría, registro, gestoría y tasación estimadas según Ley 5/2019):</p>
    <div class="table-scroll">
      <table class="data-table">
        <thead>
          <tr>
            <th>Precio vivienda</th>
            <th>ITP 2.ª mano</th>
            <th>Total gastos 2.ª mano</th>
            <th>Impuestos Obra nueva</th>
            <th>Ahorro req. (80% LTV)</th>
          </tr>
        </thead>
        <tbody>${priceRows}</tbody>
      </table>
    </div>
  </section>${bracketsHtml}`;
}

function renderPresets(presets) {
  const buttons = Object.entries(presets)
    .map(([key, item]) => `<button type="button" class="chip-btn" data-preset="${escapeHtml(key)}">${escapeHtml(item.label)}</button>`)
    .join('');
  return `<div class="preset-bar"><span class="preset-label">Ejemplos rápidos:</span>${buttons}</div>`;
}

function renderCcaaOptions(selectedKey = 'madrid') {
  return SORTED_CCAA_ENTRIES
    .map(([key, info]) => {
      const sel = key === selectedKey ? ' selected' : '';
      return `<option value="${escapeHtml(key)}"${sel}>${escapeHtml(info.name)} (ITP ${escapeHtml(info.itpDisplay)} · AJD ${info.ajdRate.toString().replace('.', ',')}%)</option>`;
    })
    .join('');
}

function renderFaqs(faqs) {
  if (!faqs || faqs.length === 0) return '';
  return `
  <section class="content-card">
    <h2>Preguntas frecuentes</h2>
    <div class="faq-list">
      ${faqs
        .map(
          (f) => `
      <details class="faq-item">
        <summary>${escapeHtml(f.q)}</summary>
        <p>${escapeHtml(f.a)}</p>
      </details>`
        )
        .join('')}
    </div>
  </section>`;
}

function renderWorkedExample(example) {
  if (!example) return '';
  return `
  <section class="content-card">
    <h2>${escapeHtml(example.heading)}</h2>
    <p class="muted">${escapeHtml(example.intro)}</p>
    <div class="breakdown-table example-table">
      ${example.rows
        .map(
          (r) =>
            `<div class="bd-row${r.total ? ' is-total' : ''}"><span>${escapeHtml(r.label)}</span><strong class="tabular">${escapeHtml(r.value)}</strong></div>`
        )
        .join('')}
    </div>
    ${example.note ? `<p class="region-note">${escapeHtml(example.note)}</p>` : ''}
  </section>`;
}

function renderOfficialSources(sources) {
  if (!sources || sources.length === 0) return '';
  return `
  <section class="content-card">
    <h2>Fuentes normativas oficiales</h2>
    <ul class="source-list">
      ${sources
        .map(
          (s) =>
            `<li><a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.label)} ↗</a></li>`
        )
        .join('')}
    </ul>
  </section>`;
}

function renderExcelCtaBanner() {
  return `
  <div class="excel-cta-banner">
    <div>
      <strong>¿Quieres analizar este escenario a 30 años o compararlo en Excel?</strong>
      <p>Descarga gratis la plantilla oficial sin macros (5 pestañas con ITP por CCAA, IRPF y control mensual de alquileres).</p>
    </div>
    <div class="cta-row compact">
      <a href="${escapeHtml(SITE.templatePath)}" download="${escapeHtml(SITE.templateFilename)}" class="btn-secondary">Descargar .XLSX gratis</a>
      <a href="/plantillas/excel-inversion-inmobiliaria/" class="btn-ghost-border">Ver qué incluye</a>
    </div>
  </div>`;
}

function renderSeoSections(sections) {
  if (!sections || sections.length === 0) return '';
  return `
  <section class="content-card prose-grid">
    ${sections
      .map(
        (sec) => `
    <article>
      <h2>${escapeHtml(sec.heading)}</h2>
      <p>${escapeHtml(sec.body)}</p>
    </article>`
      )
      .join('')}
  </section>`;
}

function renderBreadcrumbs(page) {
  if (page.path === '/') return '';
  return `
  <nav class="breadcrumbs" aria-label="Migas de pan">
    <a href="/">Inicio</a>
    <span aria-hidden="true">/</span>
    <span>${escapeHtml(page.h1)}</span>
  </nav>`;
}

function renderPageHeader(page, badgeText) {
  return `
  ${renderBreadcrumbs(page)}
  <section class="page-hero">
    ${badgeText ? `<span class="hero-badge">${escapeHtml(badgeText)}</span>` : ''}
    <h1>${escapeHtml(page.h1)}</h1>
    <p class="hero-lead">${escapeHtml(page.lead)}</p>
  </section>`;
}

function renderPurchaseCalculator(page) {
  const defaultCcaa = page.defaultCcaa || 'madrid';
  const region = CCAA_TAXES[defaultCcaa] || CCAA_TAXES.madrid;
  const resolvedSources =
    page.officialSources && page.officialSources.length > 0
      ? page.officialSources
      : page.defaultCcaa && region.officialSource
        ? [
            region.officialSource,
            { label: 'BOE — Ley 5/2019, de Crédito Inmobiliario (gastos hipotecarios)', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-2019-3814' },
          ]
        : [];

  const ccaaTableRows = SORTED_CCAA_ENTRIES
    .map(
      ([key, info]) => `
      <tr>
        <td><a href="/comunidades/${escapeHtml(key)}/">${escapeHtml(info.name)}</a></td>
        <td class="tabular">${escapeHtml(info.itpDisplay)}</td>
        <td class="tabular">${info.itpReducedRate.toString().replace('.', ',')}%</td>
        <td class="tabular">${escapeHtml(info.newBuildTaxName)} ${info.newBuildTaxRate}%</td>
        <td class="tabular">${info.ajdRate.toString().replace('.', ',')}%</td>
      </tr>`
    )
    .join('');

  return `
  ${renderPageHeader(page, `Impuestos 2026 · ${region.name}`)}
  ${renderPresets(PURCHASE_PRESETS)}
  <section class="calc-shell">
    <form id="calc-form" class="calc-card form-card" novalidate>
      <div class="card-head">
        <h2>Datos de la compraventa</h2>
        <button type="button" class="btn-ghost" id="reset-btn">Restablecer</button>
      </div>
      <div class="field-grid">
        <div class="field full">
          <label for="ccaa">Comunidad o Ciudad Autónoma</label>
          <select id="ccaa" name="ccaa">${renderCcaaOptions(defaultCcaa)}</select>
        </div>
        <div class="field">
          <label for="propertyType">Tipo de vivienda</label>
          <select id="propertyType" name="propertyType">
            <option value="segunda-mano" selected>Segunda mano (ITP)</option>
            <option value="obra-nueva">Obra nueva (IVA/IGIC/IPSI + AJD)</option>
          </select>
        </div>
        <div class="field">
          <label for="buyerProfile">Perfil del comprador</label>
          <select id="buyerProfile" name="buyerProfile">
            <option value="general" selected>Tipo general estándar</option>
            <option value="reducido">Tipo reducido (simulación si cumples requisitos)</option>
          </select>
        </div>
        <div class="field">
          <label for="price">Precio de compraventa</label>
          <div class="input-affix"><input type="number" id="price" min="0" step="1000" value="220000"><span class="affix">€</span></div>
        </div>
        <div class="field">
          <label for="cadastralRefValue">Valor de referencia del Catastro (opcional)</label>
          <div class="input-affix"><input type="number" id="cadastralRefValue" min="0" step="1000" value="0"><span class="affix">€</span></div>
        </div>
        <div class="field">
          <label for="customTaxRate">Tipo ITP/IVA manual (% — 0 = automático)</label>
          <div class="input-affix"><input type="number" id="customTaxRate" min="0" max="25" step="0.25" value="0"><span class="affix">%</span></div>
        </div>
        <div class="field">
          <label for="agencyFeePct">Comisión agencia comprador (sin IVA)</label>
          <div class="input-affix"><input type="number" id="agencyFeePct" min="0" max="10" step="0.5" value="0"><span class="affix">%</span></div>
        </div>
        <div class="field">
          <label for="renovationBudget">Presupuesto de reforma / puesta a punto</label>
          <div class="input-affix"><input type="number" id="renovationBudget" min="0" step="500" value="0"><span class="affix">€</span></div>
        </div>
        <div class="field">
          <label for="mortgageLtvPct">% Financiación hipoteca (LTV)</label>
          <div class="input-affix"><input type="number" id="mortgageLtvPct" min="0" max="100" step="5" value="80"><span class="affix">%</span></div>
        </div>
        <div class="field full check-field">
          <label class="checkbox-label">
            <input type="checkbox" id="hasMortgage" checked>
            <span>Compra con hipoteca (añade tasación; notaría/registro/AJD del préstamo van al banco según Ley 5/2019)</span>
          </label>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn-secondary" id="copy-link-btn">Copiar enlace con mis datos</button>
        <button type="button" class="btn-ghost-border" id="print-pdf-btn">Guardar resumen en PDF</button>
        <a href="/rentabilidad-alquiler/" class="btn-primary" id="transfer-rental-btn">Pasar a Rentabilidad →</a>
      </div>
    </form>

    <div class="calc-card results-card" aria-live="polite">
      <div class="card-head">
        <h2>Desglose de gastos e inversión</h2>
        <span class="pill" id="res-ccaa-badge">${escapeHtml(region.name)}</span>
      </div>
      <div class="print-inputs-summary" id="print-inputs-summary"></div>
      <div class="kpi-grid">
        <div class="kpi-box is-primary">
          <span class="kpi-label">Gastos de compra totales</span>
          <strong class="kpi-val tabular" id="kpi-total-expenses">0 €</strong>
          <span class="kpi-sub tabular" id="kpi-expense-pct">0,0% sobre precio</span>
        </div>
        <div class="kpi-box is-accent">
          <span class="kpi-label">Ahorro total necesario (cash)</span>
          <strong class="kpi-val tabular" id="kpi-cash-required">0 €</strong>
          <span class="kpi-sub" id="kpi-cash-sub">Entrada + gastos + reforma</span>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">Coste total adquisición</span>
          <strong class="kpi-val tabular" id="kpi-total-cost">0 €</strong>
          <span class="kpi-sub">Precio + gastos + reforma</span>
        </div>
      </div>

      <div class="stacked-bar-wrap">
        <div class="stacked-bar" id="purchase-bar"></div>
        <div class="bar-legend">
          <span><i class="dot c-price"></i>Entrada / Precio</span>
          <span><i class="dot c-tax"></i>Impuestos</span>
          <span><i class="dot c-fees"></i>Notaría y Registro</span>
          <span><i class="dot c-reno"></i>Reforma / Agencia</span>
        </div>
      </div>

      <div class="breakdown-table" id="purchase-breakdown"></div>
      <p class="region-note" id="res-region-note"></p>
      ${renderPrintBrandFooter()}
      ${renderExcelCtaBanner()}
    </div>
  </section>

  ${page.defaultCcaa ? renderRegionalDataMoat(defaultCcaa, region) : ''}

  <section class="content-card">
    <h2>Tabla resumen de ITP, IVA/IGIC/IPSI y AJD en España (17 CCAA + Ceuta y Melilla)</h2>
    <div class="table-scroll">
      <table class="data-table">
        <thead>
          <tr>
            <th>Comunidad / Ciudad Autónoma</th>
            <th>ITP General (2.ª mano)</th>
            <th>ITP Reducido ref.</th>
            <th>Obra Nueva</th>
            <th>AJD</th>
          </tr>
        </thead>
        <tbody>${ccaaTableRows}</tbody>
      </table>
    </div>
    <div class="cta-row">
      <a href="/comparativas/itp-por-comunidad-autonoma/" class="btn-secondary">Ver ranking interactivo de los 19 territorios por precio →</a>
    </div>
  </section>

  ${renderWorkedExample(page.workedExample)}
  ${renderSeoSections(page.seoSections)}
  ${renderOfficialSources(resolvedSources)}
  ${renderFaqs(page.faqs)}`;
}

function renderRentalCalculator(page) {
  const irpfOpts = IRPF_MARGINAL_BRACKETS.map(
    (b) => `<option value="${b.value}"${b.value === 30 ? ' selected' : ''}>${escapeHtml(b.label)}</option>`
  ).join('');
  const irpfGroups = new Map();
  for (const r of IRPF_REDUCTIONS) {
    const g = r.group || 'General';
    if (!irpfGroups.has(g)) irpfGroups.set(g, []);
    irpfGroups.get(g).push(r);
  }
  const redOpts = [...irpfGroups.entries()]
    .map(
      ([grp, items]) =>
        `<optgroup label="${escapeHtml(grp)}">${items
          .map((r) => `<option value="${r.value}"${r.value === 50 ? ' selected' : ''}>${escapeHtml(r.label)}</option>`)
          .join('')}</optgroup>`
    )
    .join('');

  return `
  ${renderPageHeader(page, 'Rentabilidad Neta + IRPF España')}
  ${renderPresets(RENTAL_PRESETS)}
  <section class="calc-shell">
    <form id="calc-form" class="calc-card form-card" novalidate>
      <div class="card-head">
        <h2>Inversión, ingresos y gastos</h2>
        <button type="button" class="btn-ghost" id="reset-btn">Restablecer</button>
      </div>
      <div class="field-grid">
        <div class="field full">
          <label for="mode">Modalidad de alquiler</label>
          <select id="mode" name="mode">
            <option value="tradicional" selected>Alquiler tradicional (vivienda completa)</option>
            <option value="habitaciones">Alquiler por habitaciones</option>
          </select>
        </div>
        <div class="field">
          <label for="purchasePrice">Precio de compra</label>
          <div class="input-affix"><input type="number" id="purchasePrice" min="0" step="1000" value="165000"><span class="affix">€</span></div>
        </div>
        <div class="field">
          <label for="purchaseCosts">Gastos e impuestos de compra</label>
          <div class="input-affix"><input type="number" id="purchaseCosts" min="0" step="500" value="18500"><span class="affix">€</span></div>
        </div>
        <div class="field">
          <label for="renovationCost">Reforma / mejora (mobiliario amortiza aparte al 10%)</label>
          <div class="input-affix"><input type="number" id="renovationCost" min="0" step="500" value="6000"><span class="affix">€</span></div>
        </div>
        <div class="field">
          <label for="occupancyMonths">Meses ocupados al año</label>
          <div class="input-affix"><input type="number" id="occupancyMonths" min="1" max="12" step="0.5" value="11.5"><span class="affix">meses</span></div>
        </div>

        <div class="field full" data-mode-only="tradicional">
          <label for="monthlyRent">Renta mensual del piso completo</label>
          <div class="input-affix"><input type="number" id="monthlyRent" min="0" step="25" value="900"><span class="affix">€/mes</span></div>
        </div>

        <div class="field" data-mode-only="habitaciones" hidden>
          <label for="rooms">Número de habitaciones</label>
          <div class="input-affix"><input type="number" id="rooms" min="1" max="12" step="1" value="4"><span class="affix">hab.</span></div>
        </div>
        <div class="field" data-mode-only="habitaciones" hidden>
          <label for="rentPerRoom">Renta media por habitación</label>
          <div class="input-affix"><input type="number" id="rentPerRoom" min="0" step="10" value="390"><span class="affix">€/mes</span></div>
        </div>

        <div class="field">
          <label for="communityMonthly">Comunidad de propietarios</label>
          <div class="input-affix"><input type="number" id="communityMonthly" min="0" step="5" value="55"><span class="affix">€/mes</span></div>
        </div>
        <div class="field">
          <label for="ibiAnnual">IBI + basuras anuales</label>
          <div class="input-affix"><input type="number" id="ibiAnnual" min="0" step="20" value="420"><span class="affix">€/año</span></div>
        </div>
        <div class="field">
          <label for="homeInsuranceAnnual">Seguro de hogar anual</label>
          <div class="input-affix"><input type="number" id="homeInsuranceAnnual" min="0" step="20" value="240"><span class="affix">€/año</span></div>
        </div>
        <div class="field">
          <label for="utilitiesMonthly">Suministros a tu cargo (luz/agua/wifi)</label>
          <div class="input-affix"><input type="number" id="utilitiesMonthly" min="0" step="10" value="0"><span class="affix">€/mes</span></div>
        </div>
        <div class="field">
          <label for="defaultInsurancePct">Seguro impago (% s/ renta)</label>
          <div class="input-affix"><input type="number" id="defaultInsurancePct" min="0" max="15" step="0.5" value="4"><span class="affix">%</span></div>
        </div>
        <div class="field">
          <label for="maintenancePct">Provisión mantenimiento (% s/ renta)</label>
          <div class="input-affix"><input type="number" id="maintenancePct" min="0" max="20" step="0.5" value="5"><span class="affix">%</span></div>
        </div>
        <div class="field">
          <label for="otherAnnual">Otros gastos anuales deducibles</label>
          <div class="input-affix"><input type="number" id="otherAnnual" min="0" step="25" value="150"><span class="affix">€/año</span></div>
        </div>
        <div class="field">
          <label for="buildingValueRatio">% Valor construcción (amort. 3% AEAT: mayor entre coste y valor catastral)</label>
          <div class="input-affix"><input type="number" id="buildingValueRatio" min="0" max="100" step="5" value="70"><span class="affix">%</span></div>
        </div>
        <div class="field">
          <label for="targetNetYieldPct">Rentabilidad neta objetivo (para precio máx. oferta)</label>
          <div class="input-affix"><input type="number" id="targetNetYieldPct" min="1" max="20" step="0.5" value="6"><span class="affix">%</span></div>
        </div>

        <div class="field full check-field">
          <label class="checkbox-label">
            <input type="checkbox" id="hasMortgage" checked>
            <span>Incluir financiación hipotecaria en cashflow, ROCE e intereses deducibles</span>
          </label>
        </div>

        <div class="field" data-mortgage-field>
          <label for="mortgageAmount">Importe de la hipoteca</label>
          <div class="input-affix"><input type="number" id="mortgageAmount" min="0" step="1000" value="132000"><span class="affix">€</span></div>
        </div>
        <div class="field" data-mortgage-field>
          <label for="mortgageTin">Tipo de interés (TIN)</label>
          <div class="input-affix"><input type="number" id="mortgageTin" min="0" max="15" step="0.05" value="2.85"><span class="affix">%</span></div>
        </div>
        <div class="field" data-mortgage-field>
          <label for="mortgageYears">Plazo hipoteca</label>
          <div class="input-affix"><input type="number" id="mortgageYears" min="1" max="40" step="1" value="25"><span class="affix">años</span></div>
        </div>

        <div class="field">
          <label for="irpfMarginalRate">Tu tipo marginal IRPF</label>
          <select id="irpfMarginalRate" name="irpfMarginalRate">${irpfOpts}</select>
        </div>
        <div class="field full">
          <label for="irpfReductionPct">Reducción IRPF aplicable (art. 23.2 LIRPF)</label>
          <select id="irpfReductionPct" name="irpfReductionPct">${redOpts}</select>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn-secondary" id="copy-link-btn">Copiar enlace con mis datos</button>
        <button type="button" class="btn-ghost-border" id="print-pdf-btn">Guardar resumen en PDF</button>
      </div>
    </form>

    <div class="calc-card results-card" aria-live="polite">
      <div class="card-head">
        <h2>Rentabilidad y flujo de caja</h2>
        <span class="pill" id="res-rental-verdict">Analizando</span>
      </div>
      <div class="print-inputs-summary" id="print-inputs-summary"></div>
      <div class="kpi-grid four-cols">
        <div class="kpi-box">
          <span class="kpi-label">Rentabilidad Bruta</span>
          <strong class="kpi-val tabular" id="kpi-gross-yield">0,0%</strong>
          <span class="kpi-sub tabular" id="kpi-gross-rent">0 €/año</span>
        </div>
        <div class="kpi-box is-primary">
          <span class="kpi-label">Rentabilidad Neta (sin IRPF)</span>
          <strong class="kpi-val tabular" id="kpi-net-pre">0,0%</strong>
          <span class="kpi-sub tabular" id="kpi-noi">NOI: 0 €/año</span>
        </div>
        <div class="kpi-box is-accent">
          <span class="kpi-label">Neta tras IRPF</span>
          <strong class="kpi-val tabular" id="kpi-net-post">0,0%</strong>
          <span class="kpi-sub tabular" id="kpi-irpf-tax">IRPF: 0 €/año</span>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">ROCE (Cash-on-Cash)</span>
          <strong class="kpi-val tabular" id="kpi-roce">0,0%</strong>
          <span class="kpi-sub tabular" id="kpi-cashflow-mo">0 €/mes neto</span>
        </div>
      </div>

      <div class="stacked-bar-wrap">
        <div class="stacked-bar" id="rental-bar"></div>
        <div class="bar-legend">
          <span><i class="dot c-profit"></i>Cashflow neto tras IRPF</span>
          <span><i class="dot c-fees"></i>Hipoteca</span>
          <span><i class="dot c-tax"></i>OPEX (gastos)</span>
          <span><i class="dot c-reno"></i>IRPF estimado</span>
        </div>
      </div>

      <div class="breakdown-table" id="rental-breakdown"></div>

      <div id="rooms-irpf-box" class="callout-box" hidden></div>
      <div id="offer-stress-box" class="callout-box is-neutral"></div>
      ${renderPrintBrandFooter()}
      ${renderExcelCtaBanner()}
    </div>
  </section>

  ${renderWorkedExample(page.workedExample)}
  ${renderSeoSections(page.seoSections)}
  ${renderOfficialSources(page.officialSources)}
  ${renderFaqs(page.faqs)}`;
}

function renderMortgageCalculator(page) {
  return `
  ${renderPageHeader(page, 'Sistema Francés · Amortización Anual')}
  ${renderPresets(MORTGAGE_PRESETS)}
  <section class="calc-shell">
    <form id="calc-form" class="calc-card form-card" novalidate>
      <div class="card-head">
        <h2>Condiciones de la hipoteca</h2>
        <button type="button" class="btn-ghost" id="reset-btn">Restablecer</button>
      </div>
      <div class="field-grid">
        <div class="field full">
          <label for="type">Modalidad de hipoteca</label>
          <select id="type" name="type">
            <option value="fija" selected>Hipoteca Fija</option>
            <option value="mixta">Hipoteca Mixta (tramo fijo + Euríbor)</option>
            <option value="variable">Hipoteca Variable (Euríbor + diferencial)</option>
          </select>
        </div>
        <div class="field">
          <label for="propertyPrice">Precio de la vivienda</label>
          <div class="input-affix"><input type="number" id="propertyPrice" min="0" step="1000" value="240000"><span class="affix">€</span></div>
        </div>
        <div class="field">
          <label for="loanAmount">Importe del préstamo</label>
          <div class="input-affix"><input type="number" id="loanAmount" min="0" step="1000" value="192000"><span class="affix">€</span></div>
        </div>
        <div class="field">
          <label for="years">Plazo total</label>
          <div class="input-affix"><input type="number" id="years" min="1" max="40" step="1" value="25"><span class="affix">años</span></div>
        </div>
        <div class="field" data-mortgage-type="fija,mixta">
          <label for="fixedRate">TIN Tramo Fijo</label>
          <div class="input-affix"><input type="number" id="fixedRate" min="0" max="15" step="0.05" value="2.80"><span class="affix">%</span></div>
        </div>
        <div class="field" data-mortgage-type="mixta" hidden>
          <label for="fixedYears">Años iniciales a tipo fijo</label>
          <div class="input-affix"><input type="number" id="fixedYears" min="1" max="25" step="1" value="5"><span class="affix">años</span></div>
        </div>
        <div class="field" data-mortgage-type="variable,mixta" hidden>
          <label for="euribor">Euríbor estimado</label>
          <div class="input-affix"><input type="number" id="euribor" min="-1" max="10" step="0.05" value="2.40"><span class="affix">%</span></div>
        </div>
        <div class="field" data-mortgage-type="variable,mixta" hidden>
          <label for="spread">Diferencial bancario</label>
          <div class="input-affix"><input type="number" id="spread" min="0" max="5" step="0.05" value="0.65"><span class="affix">%</span></div>
        </div>
        <div class="field">
          <label for="extraAnnualPayment">Amortización anticipada anual</label>
          <div class="input-affix"><input type="number" id="extraAnnualPayment" min="0" step="500" value="0"><span class="affix">€/año</span></div>
        </div>
        <div class="field">
          <label for="extraMode">Al amortizar, prefiero reducir:</label>
          <select id="extraMode" name="extraMode">
            <option value="plazo" selected>Plazo (ahorrar más intereses)</option>
            <option value="cuota">Cuota mensual</option>
          </select>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn-secondary" id="copy-link-btn">Copiar enlace con mis datos</button>
        <button type="button" class="btn-ghost-border" id="print-pdf-btn">Guardar resumen en PDF</button>
      </div>
    </form>

    <div class="calc-card results-card" aria-live="polite">
      <div class="card-head">
        <h2>Resultado y ahorro de intereses</h2>
        <span class="pill" id="res-ltv-badge">LTV 80%</span>
      </div>
      <div class="print-inputs-summary" id="print-inputs-summary"></div>
      <div class="kpi-grid">
        <div class="kpi-box is-primary">
          <span class="kpi-label" id="kpi-quota-label">Cuota mensual</span>
          <strong class="kpi-val tabular" id="kpi-phase1">0 €</strong>
          <span class="kpi-sub tabular" id="kpi-phase2">Sin cambio de tramo</span>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">Intereses totales</span>
          <strong class="kpi-val tabular" id="kpi-total-interest">0 €</strong>
          <span class="kpi-sub tabular" id="kpi-total-paid">Total pagado: 0 €</span>
        </div>
        <div class="kpi-box is-accent">
          <span class="kpi-label">Ahorro por amortización</span>
          <strong class="kpi-val tabular" id="kpi-interest-saved">0 €</strong>
          <span class="kpi-sub tabular" id="kpi-months-saved">0 meses recortados</span>
        </div>
      </div>

      <div class="stacked-bar-wrap">
        <div class="stacked-bar" id="mortgage-bar"></div>
        <div class="bar-legend">
          <span><i class="dot c-price"></i>Capital amortizado</span>
          <span><i class="dot c-tax"></i>Intereses totales</span>
        </div>
      </div>

      <details class="schedule-details" open>
        <summary>Cuadro de amortización anual (capital, intereses y saldo pendiente)</summary>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Año</th>
                <th>Pagos anuales</th>
                <th>Intereses</th>
                <th>Capital</th>
                <th>Saldo final</th>
              </tr>
            </thead>
            <tbody id="mortgage-schedule-body"></tbody>
          </table>
        </div>
      </details>
      ${renderPrintBrandFooter()}
    </div>
  </section>

  ${renderSeoSections(page.seoSections)}
  ${renderFaqs(page.faqs)}`;
}

function renderEffortCalculator(page) {
  return `
  ${renderPageHeader(page, 'Límite por Ingresos vs Ahorros')}
  <section class="calc-shell">
    <form id="calc-form" class="calc-card form-card" novalidate>
      <div class="card-head">
        <h2>Ingresos, ahorros y región</h2>
        <button type="button" class="btn-ghost" id="reset-btn">Restablecer</button>
      </div>
      <div class="field-grid">
        <div class="field full">
          <label for="ccaa">Comunidad Autónoma del inmueble</label>
          <select id="ccaa" name="ccaa">${renderCcaaOptions('madrid')}</select>
        </div>
        <div class="field">
          <label for="propertyType">Tipo de vivienda</label>
          <select id="propertyType" name="propertyType">
            <option value="segunda-mano" selected>Segunda mano (ITP)</option>
            <option value="obra-nueva">Obra nueva (IVA/IGIC + AJD)</option>
          </select>
        </div>
        <div class="field">
          <label for="monthlyNetIncome">Ingresos netos mensuales del hogar</label>
          <div class="input-affix"><input type="number" id="monthlyNetIncome" min="0" step="100" value="3200"><span class="affix">€/mes</span></div>
        </div>
        <div class="field">
          <label for="otherMonthlyDebts">Otras cuotas mensuales (coche, préstamos)</label>
          <div class="input-affix"><input type="number" id="otherMonthlyDebts" min="0" step="50" value="0"><span class="affix">€/mes</span></div>
        </div>
        <div class="field">
          <label for="availableSavings">Ahorros totales disponibles</label>
          <div class="input-affix"><input type="number" id="availableSavings" min="0" step="1000" value="65000"><span class="affix">€</span></div>
        </div>
        <div class="field">
          <label for="maxEffortPct">Ratio máximo de endeudamiento</label>
          <div class="input-affix"><input type="number" id="maxEffortPct" min="15" max="45" step="1" value="35"><span class="affix">%</span></div>
        </div>
        <div class="field">
          <label for="maxLtvPct">% Financiación bancaria esperada</label>
          <div class="input-affix"><input type="number" id="maxLtvPct" min="50" max="100" step="5" value="80"><span class="affix">%</span></div>
        </div>
        <div class="field">
          <label for="interestRate">TIN hipotecario estimado</label>
          <div class="input-affix"><input type="number" id="interestRate" min="0" max="12" step="0.1" value="2.9"><span class="affix">%</span></div>
        </div>
        <div class="field">
          <label for="years">Plazo hipoteca</label>
          <div class="input-affix"><input type="number" id="years" min="5" max="40" step="1" value="30"><span class="affix">años</span></div>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn-secondary" id="copy-link-btn">Copiar enlace con mis datos</button>
        <button type="button" class="btn-ghost-border" id="print-pdf-btn">Guardar resumen en PDF</button>
      </div>
    </form>

    <div class="calc-card results-card" aria-live="polite">
      <div class="card-head">
        <h2>Precio máximo estimado según tus condiciones</h2>
        <span class="pill" id="res-limiting-badge">Limitado por ahorros</span>
      </div>
      <div class="print-inputs-summary" id="print-inputs-summary"></div>
      <div class="kpi-grid">
        <div class="kpi-box is-accent">
          <span class="kpi-label" id="kpi-max-price-label">Precio máximo estimado (80% financiado)</span>
          <strong class="kpi-val tabular" id="kpi-max-price">0 €</strong>
          <span class="kpi-sub tabular" id="kpi-est-quota">Cuota est.: 0 €/mes</span>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">Tope por ingresos</span>
          <strong class="kpi-val tabular" id="kpi-by-income">0 €</strong>
          <span class="kpi-sub tabular" id="kpi-max-quota">Cuota máx.: 0 €/mes</span>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">Tope por ahorros + impuestos</span>
          <strong class="kpi-val tabular" id="kpi-by-savings">0 €</strong>
          <span class="kpi-sub tabular" id="kpi-savings-gap">Faltan 0 €</span>
        </div>
      </div>

      <div class="breakdown-table" id="effort-breakdown"></div>
      ${renderPrintBrandFooter()}
    </div>
  </section>

  ${renderSeoSections(page.seoSections)}
  ${renderFaqs(page.faqs)}`;
}

function renderCcaaRankingPage(page) {
  const defaultPrice = 250000;
  const ranked = SORTED_CCAA_ENTRIES.map(([slug, info]) => {
    const res = calculatePurchaseCosts({
      ccaa: slug,
      propertyType: 'segunda-mano',
      buyerProfile: 'general',
      price: defaultPrice,
      hasMortgage: true,
      mortgageLtvPct: 80,
    });
    return { slug, info, res };
  }).sort((a, b) => a.res.totalTaxes - b.res.totalTaxes || a.info.name.localeCompare(b.info.name, 'es'));

  const minTax = ranked[0].res.totalTaxes;
  const maxTax = ranked[ranked.length - 1].res.totalTaxes;
  const cheapestTies = ranked.filter((x) => x.res.totalTaxes === minTax);
  const priciestTies = ranked.filter((x) => x.res.totalTaxes === maxTax);
  const cheapestLabel =
    cheapestTies.length <= 2
      ? cheapestTies.map((x) => x.info.name).join(' y ')
      : `${cheapestTies[0].info.name} y ${cheapestTies.length - 1} más`;
  const priciestLabel =
    priciestTies.length <= 2
      ? priciestTies.map((x) => x.info.name).join(' y ')
      : `${priciestTies[0].info.name} y ${priciestTies.length - 1} más`;
  const maxSpread = maxTax - minTax;

  let currentRank = 1;
  const staticRows = ranked
    .map(({ slug, info, res }, idx) => {
      if (idx > 0 && res.totalTaxes > ranked[idx - 1].res.totalTaxes) {
        currentRank = idx + 1;
      }
      const isLowest = res.totalTaxes === minTax;
      return `
      <tr>
        <td class="tabular"><span class="rank-badge${currentRank <= 3 ? ' is-top' : ''}">#${currentRank}</span></td>
        <td><a href="/comunidades/${escapeHtml(slug)}/"><strong>${escapeHtml(info.name)}</strong></a></td>
        <td class="tabular">${escapeHtml(res.primaryTaxName)} ${fmtPctStatic(res.primaryEffectiveRate, 2)}${res.ajdAmount > 0 ? ` + AJD ${fmtPctStatic(res.ajdRateApplied, 2)}` : ''}</td>
        <td class="tabular"><strong>${fmtEurStatic(res.totalTaxes)}</strong></td>
        <td class="tabular">${fmtEurStatic(res.totalPurchaseExpenses)} (${fmtPctStatic(res.expensePctOverPrice)})</td>
        <td class="tabular">${isLowest ? 'Mínimo' : `+${fmtEurStatic(res.totalTaxes - minTax)}`}</td>
      </tr>`;
    })
    .join('');

  return `
  ${renderPageHeader(page, 'Comparativa Fiscal 2026 · 19 Territorios')}
  <section class="content-card">
    <form id="calc-form" class="ranking-controls" novalidate>
      <div class="field-grid ranking-grid">
        <div class="field">
          <label for="price">Precio de la vivienda</label>
          <div class="input-affix"><input type="number" id="price" min="20000" step="10000" value="${defaultPrice}"><span class="affix">€</span></div>
        </div>
        <div class="field">
          <label for="propertyType">Tipo de vivienda (tipo general)</label>
          <select id="propertyType" name="propertyType">
            <option value="segunda-mano" selected>Segunda mano (ITP general)</option>
            <option value="obra-nueva">Obra nueva (IVA/IGIC/IPSI + AJD)</option>
          </select>
        </div>
        <div class="field check-field ranking-check">
          <label class="checkbox-label">
            <input type="checkbox" id="hasMortgage" checked>
            <span>Incluir tasación hipoteca</span>
          </label>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn-secondary" id="copy-link-btn">Copiar enlace de esta comparativa</button>
        <button type="button" class="btn-ghost-border" id="print-pdf-btn">Guardar ranking en PDF</button>
      </div>
    </form>

    <div class="results-card ranking-results" aria-live="polite">
      <div class="print-inputs-summary" id="print-inputs-summary"></div>
      <div class="kpi-grid">
        <div class="kpi-box is-accent">
          <span class="kpi-label">Más barata en impuestos</span>
          <strong class="kpi-val" id="rank-cheapest-name">${escapeHtml(cheapestLabel)}</strong>
          <span class="kpi-sub tabular" id="rank-cheapest-val">${fmtEurStatic(minTax)} en impuestos</span>
        </div>
        <div class="kpi-box is-primary">
          <span class="kpi-label">Más cara en impuestos</span>
          <strong class="kpi-val" id="rank-priciest-name">${escapeHtml(priciestLabel)}</strong>
          <span class="kpi-sub tabular" id="rank-priciest-val">${fmtEurStatic(maxTax)} en impuestos</span>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">Diferencia fiscal máxima</span>
          <strong class="kpi-val tabular" id="rank-spread-val">${fmtEurStatic(maxSpread)}</strong>
          <span class="kpi-sub" id="rank-spread-sub">Para una vivienda de ${fmtEurStatic(defaultPrice)}</span>
        </div>
      </div>

      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Pos.</th>
              <th>Territorio</th>
              <th>Impuesto aplicado</th>
              <th>Total impuestos</th>
              <th>Total gastos compra</th>
              <th>Diferencia respecto al mínimo</th>
            </tr>
          </thead>
          <tbody id="ccaa-ranking-body">${staticRows}</tbody>
        </table>
      </div>
      <p class="region-note">Comparativa a tipo general estándar para comparar territorios en igualdad de condiciones. Para simular bonificaciones específicas (jóvenes, vivienda habitual o familia numerosa), entra en la guía de cada territorio.</p>
      ${renderPrintBrandFooter()}
    </div>
  </section>

  ${renderSeoSections(page.seoSections)}
  ${renderOfficialSources(page.officialSources)}
  ${renderFaqs(page.faqs)}`;
}

function renderComparisonPage(page) {
  const cols = page.comparisonTable.columns;
  const rows = page.comparisonTable.rows;
  return `
  ${renderPageHeader(page, 'Comparativa · Datos 2026')}
  <section class="content-card">
    <div class="table-scroll">
      <table class="data-table">
        <thead>
          <tr>${cols.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => `<tr>${r.map((cell, idx) => (idx === 0 ? `<td><strong>${escapeHtml(cell)}</strong></td>` : `<td>${escapeHtml(cell)}</td>`)).join('')}</tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
    ${
      page.relatedLinks
        ? `<div class="cta-row">${page.relatedLinks
            .map((l, i) => `<a href="${escapeHtml(l.href)}" class="${i === 0 ? 'btn-primary' : 'btn-secondary'}">${escapeHtml(l.label)}</a>`)
            .join('')}</div>`
        : ''
    }
  </section>
  ${renderSeoSections(page.seoSections)}
  ${renderFaqs(page.faqs)}`;
}

function renderTemplatePage(page) {
  return `
  ${renderPageHeader(page, 'Archivo .XLSX Nativo · Sin Macros · 5 Pestañas')}
  <section class="content-card template-hero-card">
    <div class="template-grid">
      <div>
        <h2>Qué resuelve esta hoja profesional</h2>
        <p>Diseñada específicamente para el mercado inmobiliario y fiscal español. Sustituye hojas improvisadas por un libro conectado donde cambias el precio o la Comunidad Autónoma y se recalculan impuestos, hipoteca, IRPF y flujo de caja a 30 años al instante.</p>
        <ul class="feature-list">
          <li><strong>1. Resumen Ejecutivo:</strong> Panel de KPIs, semáforo de viabilidad y resumen YTD de cobros reales.</li>
          <li><strong>2. Gastos de Compra:</strong> Tabla automática con las 17 CCAA + Ceuta y Melilla (ITP, IVA/IGIC/IPSI y AJD) mediante <code>INDEX/MATCH</code>.</li>
          <li><strong>3. Análisis de Alquiler:</strong> Selector Tradicional / Habitaciones, OPEX, hipoteca (<code>PMT</code>) y cálculo fiscal de IRPF (RDL 29/2026 y régimen transitorio).</li>
          <li><strong>4. Proyección a 30 Años:</strong> Tabla dinámica año 1 a 30 con revalorización, inflación de rentas, amortización de deuda y patrimonio neto.</li>
          <li><strong>5. Control de Alquileres:</strong> Registro mensual de rentas cobradas y gastos deducibles listo para la declaración de la Renta.</li>
        </ul>
        <div class="cta-row">
          <a href="${escapeHtml(SITE.templatePath)}" download="${escapeHtml(SITE.templateFilename)}" class="btn-primary">Descargar Plantilla .XLSX Gratis</a>
          <a href="/rentabilidad-alquiler/" class="btn-secondary">Probar Calculadora Web →</a>
        </div>
        <!-- PHASE 2 HOOK: Sustituir o complementar descarga gratuita con checkout de versión Pro ampliada en Fase 2 -->
      </div>
      <div class="template-preview-box">
        <h3>Especificaciones técnicas</h3>
        <div class="breakdown-table">
          <div class="bd-row"><span>Formato</span><strong>Excel (.xlsx) / Google Sheets</strong></div>
          <div class="bd-row"><span>Macros VBA</span><strong>Ninguna (100% fórmulas limpias)</strong></div>
          <div class="bd-row"><span>Pestañas</span><strong>5 hojas enlazadas</strong></div>
          <div class="bd-row"><span>Cobertura fiscal</span><strong>19 territorios de España</strong></div>
          <div class="bd-row"><span>Coste</span><strong>0 € (descarga directa sin registro)</strong></div>
        </div>
      </div>
    </div>
  </section>
  ${renderFaqs(page.faqs)}`;
}

function renderHubHome(page) {
  return `
  <section class="home-hero">
    <span class="hero-badge">Calculadoras gratuitas · Sin registro · Datos fiscales diciembre 2026</span>
    <h1>${escapeHtml(page.h1)}</h1>
    <p class="hero-lead">${escapeHtml(page.lead)}</p>
    <div class="cta-row">
      <a href="/gastos-compra-vivienda/" class="btn-primary">Calcular Gastos e ITP →</a>
      <a href="/rentabilidad-alquiler/" class="btn-secondary">Rentabilidad de Alquiler</a>
      <a href="/plantillas/excel-inversion-inmobiliaria/" class="btn-ghost-border">Plantilla Excel (.xlsx)</a>
    </div>
  </section>

  <section class="hub-grid">
    <a href="/gastos-compra-vivienda/" class="hub-card">
      <span class="hub-tag">Impuestos CCAA</span>
      <h2>Gastos de Compra + ITP / IVA / AJD</h2>
      <p>Calcula impuestos en las 17 Comunidades Autónomas, Ceuta y Melilla, valor de referencia de Catastro, notaría y registro.</p>
      <span class="hub-cta">Abrir calculadora →</span>
    </a>
    <a href="/rentabilidad-alquiler/" class="hub-card">
      <span class="hub-tag">Inversión y Fiscalidad</span>
      <h2>Rentabilidad Neta y Habitaciones</h2>
      <p>Simula alquiler tradicional o por habitaciones con OPEX reales, hipoteca, amortización del 3% y reducciones de IRPF.</p>
      <span class="hub-cta">Calcular rentabilidad →</span>
    </a>
    <a href="/simulador-hipoteca/" class="hub-card">
      <span class="hub-tag">Financiación</span>
      <h2>Simulador Hipoteca y Amortización</h2>
      <p>Compara hipoteca fija, mixta o variable, consulta los 30 años de cuadro y mide tu ahorro amortizando capital.</p>
      <span class="hub-cta">Simular cuota →</span>
    </a>
    <a href="/esfuerzo-hipotecario/" class="hub-card">
      <span class="hub-tag">Capacidad Real</span>
      <h2>Esfuerzo Hipotecario y Entrada</h2>
      <p>Descubre el precio máximo que puedes pagar combinando tu ratio de endeudamiento (30%-35%) y tus ahorros.</p>
      <span class="hub-cta">Calcular tope →</span>
    </a>
  </section>

  <section class="content-card">
    <h2>Guías fiscales por Comunidad Autónoma (17 CCAA + Ceuta y Melilla)</h2>
    <p class="muted">Accede directamente a la calculadora preconfigurada con los tramos vigentes de ITP, IVA/IGIC/IPSI y AJD de las 19 autonomías, ordenadas alfabéticamente:</p>
    <div class="region-chips">
      ${SORTED_CCAA_ENTRIES.map(([key, info]) => {
        const ajdStr = info.ajdRate.toString().replace('.', ',');
        const newBuildSummary =
          info.newBuildTaxName === 'IVA'
            ? `AJD ${ajdStr}%`
            : `${info.newBuildTaxName} ${info.newBuildTaxRate}% · AJD ${ajdStr}%`;
        return `<a href="/comunidades/${escapeHtml(key)}/" class="region-chip"><strong>${escapeHtml(info.name)}</strong><span>ITP ${escapeHtml(info.itpDisplay)} · ${escapeHtml(newBuildSummary)}</span></a>`;
      }).join('')}
    </div>
  </section>

  <section class="content-card">
    <h2>Comparativas y plantilla profesional</h2>
    <div class="three-col-links">
      <a href="/comparativas/itp-por-comunidad-autonoma/" class="mini-card">
        <h3>Ranking de ITP en los 19 territorios (2026)</h3>
        <p>Compara en euros dónde es más barato o más caro comprar vivienda.</p>
      </a>
      <a href="/comparativas/hipoteca-fija-vs-mixta-vs-variable/" class="mini-card">
        <h3>Hipoteca Fija vs Mixta vs Variable</h3>
        <p>Riesgo de Euríbor, comisiones por ley y perfil recomendado.</p>
      </a>
      <a href="/comparativas/alquiler-tradicional-vs-habitaciones/" class="mini-card">
        <h3>Tradicional vs Habitaciones</h3>
        <p>Cashflow real tras suministros, rotación y reglas del IRPF.</p>
      </a>
      <a href="/plantillas/excel-inversion-inmobiliaria/" class="mini-card">
        <h3>Plantilla Excel / Google Sheets</h3>
        <p>5 pestañas sin macros con proyección a 30 años y control mensual.</p>
      </a>
    </div>
  </section>

  ${renderFaqs(page.faqs)}`;
}

function renderStaticPage(page) {
  return `
  ${renderPageHeader(page, 'PisoNeto · Información')}
  ${renderSeoSections(page.seoSections)}
  <section class="content-card">
    <div class="cta-row">
      <a href="/" class="btn-primary">Volver al inicio</a>
      <a href="/gastos-compra-vivienda/" class="btn-secondary">Calculadora de Gastos e ITP</a>
    </div>
  </section>`;
}

export function renderPageBody(page) {
  switch (page.calculator) {
    case 'hub':
      return renderHubHome(page);
    case 'purchase':
      return renderPurchaseCalculator(page);
    case 'rental':
      return renderRentalCalculator(page);
    case 'mortgage':
      return renderMortgageCalculator(page);
    case 'effort':
      return renderEffortCalculator(page);
    case 'ccaa-ranking':
      return renderCcaaRankingPage(page);
    case 'comparison':
      return renderComparisonPage(page);
    case 'template':
      return renderTemplatePage(page);
    default:
      return renderStaticPage(page);
  }
}

export function renderNotFoundPage() {
  return `
  <section class="content-card not-found">
    <span class="hero-badge">Error 404</span>
    <h1>Página no encontrada</h1>
    <p class="hero-lead">La calculadora o guía inmobiliaria que buscas no existe o ha cambiado de ruta.</p>
    <div class="cta-row">
      <a href="/" class="btn-primary">Ir al Hub Principal</a>
      <a href="/gastos-compra-vivienda/" class="btn-secondary">Gastos de Compra e ITP</a>
      <a href="/rentabilidad-alquiler/" class="btn-secondary">Rentabilidad Alquiler</a>
    </div>
  </section>`;
}
