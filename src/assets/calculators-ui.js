import { MORTGAGE_PRESETS, PURCHASE_PRESETS, RENTAL_PRESETS, SORTED_CCAA_ENTRIES } from '../data/taxes.mjs';
import { calculateMortgage, calculateMortgageEffort, calculatePurchaseCosts, calculateRentalYield } from '../lib/calculators.mjs';
import { applyFormValues, buildShareUrl, formatEur, formatPctEs, initThemeAndNav, readFormValues, readHashParams, readQueryParams, renderBreakdownRows, setBarSegments, showToast } from './app.js';

function setPrintInputsSummary(parts) {
  const el = document.getElementById('print-inputs-summary');
  if (!el) return;
  const dateStr = new Date().toLocaleDateString('es-ES');
  el.textContent = `Hipótesis (${dateStr}): ${parts.join(' · ')}`;
}

function syncPurchaseView() {
  const form = document.getElementById('calc-form');
  if (!form) return;
  const values = readFormValues(form);
  const res = calculatePurchaseCosts(values);

  const ltvField = document.getElementById('mortgageLtvPct')?.closest('.field');
  if (ltvField) ltvField.hidden = !values.hasMortgage;

  document.getElementById('res-ccaa-badge').textContent = res.ccaaName;
  document.getElementById('kpi-total-expenses').textContent = formatEur(res.totalPurchaseExpenses);
  document.getElementById('kpi-expense-pct').textContent = `${formatPctEs(res.expensePctOverPrice)} sobre precio`;
  document.getElementById('kpi-cash-required').textContent = formatEur(res.cashRequired);
  document.getElementById('kpi-cash-sub').textContent = res.hasMortgage
    ? `Entrada (${formatEur(res.downPayment)}) + gastos`
    : 'Compra 100% al contado';
  document.getElementById('kpi-total-cost').textContent = formatEur(res.totalAcquisitionCost);

  setBarSegments('purchase-bar', [
    { label: 'Entrada', value: res.downPayment, cls: 'c-price' },
    { label: 'Impuestos', value: res.totalTaxes, cls: 'c-tax' },
    { label: 'Formalización', value: res.totalFormalities, cls: 'c-fees' },
    { label: 'Reforma y Agencia', value: res.renovationBudget + res.agencyFeeAmount, cls: 'c-reno' },
  ]);

  const rows = [
    { label: `Base imponible fiscal${res.cadastralAdjustmentApplied ? ' (valor Catastro)' : ''}`, value: formatEur(res.taxBase) },
    { label: `${res.primaryTaxName} (${formatPctEs(res.primaryEffectiveRate, 2)})`, value: formatEur(res.primaryTaxAmount) },
  ];
  if (res.ajdAmount > 0) {
    rows.push({ label: `AJD Obra Nueva (${formatPctEs(res.ajdRateApplied, 2)})`, value: formatEur(res.ajdAmount) });
  }
  rows.push(
    { label: 'Notaría compraventa (estimada)', value: formatEur(res.notaryCost) },
    { label: 'Registro de la Propiedad (estimado)', value: formatEur(res.registryCost) },
    { label: 'Gestoría compraventa', value: formatEur(res.gestoriaCost) }
  );
  if (res.hasMortgage) {
    rows.push({ label: 'Tasación homologada hipoteca', value: formatEur(res.appraisalCost) });
  }
  if (res.agencyFeeAmount > 0) {
    rows.push({ label: 'Honorarios agencia comprador (IVA incl.)', value: formatEur(res.agencyFeeAmount) });
  }
  rows.push(
    { label: 'Total gastos e impuestos de compra', value: `${formatEur(res.totalPurchaseExpenses)} (${formatPctEs(res.expensePctOverPrice)})`, total: true },
    { label: res.hasMortgage ? `Hipoteca (${res.mortgageLtvPct}%)` : 'Sin hipoteca', value: formatEur(res.mortgageAmount) },
    { label: 'Ahorros totales necesarios (entrada + gastos + reforma)', value: formatEur(res.cashRequired), total: true, tone: 'positive' }
  );

  renderBreakdownRows('purchase-breakdown', rows);
  const noteEl = document.getElementById('res-region-note');
  if (noteEl) {
    const parts = [`${res.ccaaName}: ${res.ccaaNotes}`];
    if (values.buyerProfile === 'reducido') {
      if (res.reducedCapExceeded) {
        parts.push(
          `Límite superado: la base imponible (${formatEur(res.taxBase)}) excede el tope de ${formatEur(res.reducedMaxPrice)} del tipo reducido orientativo, por lo que se aplica el tipo general.`
        );
      } else {
        parts.push(`Perfil reducido aplicado: ${res.itpReducedNote}`);
      }
    }
    if (res.cliffJumpWarning) {
      parts.push(res.cliffJumpWarning);
    }
    noteEl.textContent = parts.join(' ');
  }

  setPrintInputsSummary([
    res.ccaaName,
    res.propertyType === 'obra-nueva' ? 'Obra nueva' : '2.ª mano',
    values.buyerProfile === 'reducido' && !res.reducedCapExceeded ? 'Perfil reducido' : 'Tipo general',
    `Precio ${formatEur(res.price)}`,
    res.cadastralAdjustmentApplied ? `Catastro ${formatEur(res.taxBase)}` : null,
    res.hasMortgage ? `Hipoteca ${res.mortgageLtvPct}%` : 'Al contado',
    res.renovationBudget > 0 ? `Reforma ${formatEur(res.renovationBudget)}` : null,
  ].filter(Boolean));

  const transferBtn = document.getElementById('transfer-rental-btn');
  if (transferBtn) {
    transferBtn.href = '/rentabilidad-alquiler/';
    transferBtn.dataset.transferPayload = JSON.stringify({
      purchasePrice: res.price,
      purchaseCosts: Math.round(res.totalPurchaseExpenses),
      renovationCost: Math.round(res.renovationBudget),
      hasMortgage: res.hasMortgage,
      mortgageAmount: Math.round(res.mortgageAmount),
    });
  }
}

function syncRentalView() {
  const form = document.getElementById('calc-form');
  if (!form) return;
  const values = readFormValues(form);
  const isRooms = values.mode === 'habitaciones';

  form.querySelectorAll('[data-mode-only]').forEach((el) => {
    el.hidden = el.getAttribute('data-mode-only') !== values.mode;
  });
  form.querySelectorAll('[data-mortgage-field]').forEach((el) => {
    el.hidden = !values.hasMortgage;
  });

  const res = calculateRentalYield(values);

  document.getElementById('kpi-gross-yield').textContent = formatPctEs(res.grossYieldPct);
  document.getElementById('kpi-gross-rent').textContent = `${formatEur(res.grossAnnualRent)}/año bruto`;
  document.getElementById('kpi-net-pre').textContent = formatPctEs(res.netYieldPreTaxPct);
  document.getElementById('kpi-noi').textContent = `NOI: ${formatEur(res.noiAnnual)}/año`;
  document.getElementById('kpi-net-post').textContent = formatPctEs(res.netYieldPostTaxPct);
  document.getElementById('kpi-irpf-tax').textContent = `IRPF: ${formatEur(res.annualIrpfTax)}/año`;
  document.getElementById('kpi-roce').textContent =
    res.roceCashOnCashPct === null ? 'N/A' : formatPctEs(res.roceCashOnCashPct);
  document.getElementById('kpi-cashflow-mo').textContent =
    res.roceCashOnCashPct === null
      ? `${formatEur(res.cashflowPostTaxMonthly)}/mes (0 € propios)`
      : `${formatEur(res.cashflowPostTaxMonthly)}/mes neto`;

  const badge = document.getElementById('res-rental-verdict');
  if (badge) {
    badge.className = 'pill';
    if (res.netYieldPostTaxPct >= 5.5 && res.cashflowPostTaxMonthly >= 0) {
      badge.classList.add('is-good');
      badge.textContent = isRooms ? 'Alta rentabilidad (Habitaciones)' : 'Operación atractiva';
    } else if (res.cashflowPostTaxMonthly < 0) {
      badge.classList.add('is-bad');
      badge.textContent = 'Cashflow mensual negativo';
    } else {
      badge.classList.add('is-warn');
      badge.textContent = 'Rentabilidad moderada';
    }
  }

  setBarSegments('rental-bar', [
    { label: 'Cashflow neto', value: Math.max(0, res.cashflowPostTaxAnnual), cls: 'c-profit' },
    { label: 'Cuota hipoteca', value: res.annualMortgage, cls: 'c-fees' },
    { label: 'Gastos OPEX', value: res.totalOpexAnnual, cls: 'c-tax' },
    { label: 'IRPF', value: res.annualIrpfTax, cls: 'c-reno' },
  ]);

  const occStr = String(res.occupancyMonths).replace('.', ',');
  renderBreakdownRows('rental-breakdown', [
    { label: 'Inversión total (compra + gastos + reforma)', value: formatEur(res.totalInvestment) },
    { label: 'Capital propio aportado', value: formatEur(res.ownCapitalInvested) },
    { label: `Ingresos efectivos (${occStr} meses)`, value: `${formatEur(res.effectiveAnnualRent)}/año` },
    { label: 'Gastos anuales (OPEX: comunidad, IBI, seguros, mant.)', value: `-${formatEur(res.totalOpexAnnual)}/año` },
    { label: 'NOI (Beneficio operativo antes de deuda e IRPF)', value: `${formatEur(res.noiAnnual)}/año`, total: true },
    { label: res.hasMortgage ? `Cuota hipoteca (${formatEur(res.monthlyMortgage)}/mes)` : 'Sin hipoteca', value: `-${formatEur(res.annualMortgage)}/año` },
    { label: `Amortización fiscal deducible est. 3% (${occStr} meses, orientativa sin catastro)`, value: `${formatEur(res.deductibleAmortization)}/año` },
    { label: `Base imponible IRPF tras reducción (${values.irpfReductionPct}%)`, value: `${formatEur(res.taxableBaseIrpf)}/año` },
    { label: `IRPF estimado (${values.irpfMarginalRate}%)`, value: `-${formatEur(res.annualIrpfTax)}/año` },
    {
      label: 'Cashflow neto anual después de impuestos',
      value: `${formatEur(res.cashflowPostTaxAnnual)}/año (${formatEur(res.cashflowPostTaxMonthly)}/mes)`,
      total: true,
      tone: res.cashflowPostTaxAnnual >= 0 ? 'positive' : 'negative',
    },
  ]);

  setPrintInputsSummary([
    isRooms ? `Habitaciones (${values.rooms} × ${formatEur(values.rentPerRoom)})` : `Tradicional (${formatEur(values.monthlyRent)}/mes)`,
    `Compra ${formatEur(res.purchasePrice)}`,
    `Gastos ${formatEur(res.purchaseCosts)}`,
    `Ocupación ${occStr} meses`,
    res.hasMortgage ? `Hipoteca ${formatEur(res.mortgageAmount)} al ${formatPctEs(values.mortgageTin, 2)}` : 'Sin hipoteca',
    `IRPF marginal ${values.irpfMarginalRate}% · Reducción ${values.irpfReductionPct}%`,
  ]);

  const roomsBox = document.getElementById('rooms-irpf-box');
  if (roomsBox) {
    roomsBox.hidden = !isRooms;
    if (isRooms && res.roomsIrpfComparison) {
      const cmp = res.roomsIrpfComparison;
      roomsBox.innerHTML = `
        <h3>Alquiler por habitaciones: impacto de la reducción IRPF</h3>
        <p>En habitaciones solo aplica la reducción del 50% si son contratos de vivienda habitual bajo LAU (no temporada). Compara ambos escenarios:</p>
        <div class="callout-grid">
          <div class="callout-stat">
            <span>Sin reducción (0% · temporada)</span>
            <strong class="tabular">${formatEur(cmp.cashflowMonthlyAt0)}/mes · ${formatPctEs(cmp.netYieldPostAt0)} neta</strong>
          </div>
          <div class="callout-stat">
            <span>Con reducción (50% · habitual LAU)</span>
            <strong class="tabular">${formatEur(cmp.cashflowMonthlyAt50)}/mes · ${formatPctEs(cmp.netYieldPostAt50)} neta</strong>
          </div>
        </div>`;
    }
  }

  const offerBox = document.getElementById('offer-stress-box');
  if (offerBox) {
    const gapText =
      res.offerGap > 0
        ? `Necesitas negociar <strong>-${formatEur(res.offerGap)}</strong> respecto al precio actual`
        : 'El precio actual ya cumple tu rentabilidad objetivo';
    const stress = res.stressTest;
    offerBox.innerHTML = `
      <h3>Precio máximo de oferta y test de estrés</h3>
      <p>Para lograr un <strong>${formatPctEs(res.targetNetYieldPct)}</strong> neto antes de IRPF con esta renta y gastos, tu precio máximo de compra es <strong class="tabular">${formatEur(res.maxOfferPrice)}</strong> (${gapText}).</p>
      ${
        stress
          ? `<div class="callout-grid three-cols">
              <div class="callout-stat"><span>Hipoteca +1,0% TIN</span><strong class="tabular">${formatEur(stress.ratePlus1Pct)}/mes</strong></div>
              <div class="callout-stat"><span>1 mes extra vacío/año</span><strong class="tabular">${formatEur(stress.minus1Month)}/mes</strong></div>
              <div class="callout-stat"><span>Ambos a la vez</span><strong class="tabular">${formatEur(stress.combined)}/mes</strong></div>
            </div>`
          : ''
      }`;
  }
}

function syncMortgageView() {
  const form = document.getElementById('calc-form');
  if (!form) return;
  const values = readFormValues(form);

  form.querySelectorAll('[data-mortgage-type]').forEach((el) => {
    const allowed = el.getAttribute('data-mortgage-type').split(',');
    el.hidden = !allowed.includes(values.type);
  });

  const res = calculateMortgage(values);

  document.getElementById('res-ltv-badge').textContent = `LTV ${formatPctEs(res.ltvPct, 0)}`;
  document.getElementById('kpi-quota-label').textContent =
    res.type === 'mixta'
      ? `Cuota tramo fijo (${res.fixedYears} años)`
      : res.extraAnnualPayment > 0 && res.extraMode === 'cuota'
        ? 'Cuota mensual inicial'
        : 'Cuota mensual';
  document.getElementById('kpi-phase1').textContent = formatEur(res.phase1MonthlyPayment, true);
  document.getElementById('kpi-phase2').textContent =
    res.type === 'mixta'
      ? res.phase2MonthlyPayment === null
        ? 'Liquidada antes del tramo variable'
        : `Tramo variable est.: ${formatEur(res.phase2MonthlyPayment, true)}/mes`
      : res.type === 'variable'
        ? `TIN aplicado: ${formatPctEs(res.variableRate, 2)}`
        : `TIN fijo: ${formatPctEs(res.fixedRate, 2)}`;

  document.getElementById('kpi-total-interest').textContent = formatEur(res.totalInterest);
  document.getElementById('kpi-total-paid').textContent = `Total pagado: ${formatEur(res.totalPaid)}`;
  document.getElementById('kpi-interest-saved').textContent = formatEur(res.interestSaved);
  const yrsSaved = Math.floor(res.monthsSaved / 12);
  const remMo = res.monthsSaved % 12;
  document.getElementById('kpi-months-saved').textContent =
    res.monthsSaved > 0
      ? `${yrsSaved} años y ${remMo} meses menos`
      : res.extraAnnualPayment > 0 && res.extraMode === 'cuota'
        ? 'Mantienes el plazo y reduces las cuotas futuras'
        : 'Añade amortización extra para ver ahorro';

  setPrintInputsSummary([
    `Hipoteca ${res.type}`,
    `Capital ${formatEur(res.loanAmount)} (${formatPctEs(res.ltvPct, 0)} LTV)`,
    `Plazo ${res.years} años`,
    res.type === 'variable'
      ? `TIN aplicado ${formatPctEs(res.variableRate, 2)}`
      : res.type === 'mixta'
        ? `Fijo ${formatPctEs(res.fixedRate, 2)} (${res.fixedYears} años) → Variable ${formatPctEs(res.variableRate, 2)}`
        : `TIN fijo ${formatPctEs(res.fixedRate, 2)}`,
    res.extraAnnualPayment > 0 ? `Amort. extra ${formatEur(res.extraAnnualPayment)}/año (${res.extraMode})` : null,
  ].filter(Boolean));

  setBarSegments('mortgage-bar', [
    { label: 'Capital', value: res.loanAmount, cls: 'c-price' },
    { label: 'Intereses', value: res.totalInterest, cls: 'c-tax' },
  ]);

  const tbody = document.getElementById('mortgage-schedule-body');
  if (tbody) {
    tbody.innerHTML = res.annualSchedule
      .map(
        (row) => `
      <tr>
        <td class="tabular">Año ${row.year}</td>
        <td class="tabular">${formatEur(row.annualPayment)}</td>
        <td class="tabular">${formatEur(row.interestPaid)}</td>
        <td class="tabular">${formatEur(row.principalPaid)}</td>
        <td class="tabular"><strong>${formatEur(row.endingBalance)}</strong></td>
      </tr>`
      )
      .join('');
  }
}

function syncEffortView() {
  const form = document.getElementById('calc-form');
  if (!form) return;
  const values = readFormValues(form);
  const res = calculateMortgageEffort(values);

  const maxPriceLabel = document.getElementById('kpi-max-price-label');
  if (maxPriceLabel) {
    maxPriceLabel.textContent = `Precio máximo estimado (${res.maxLtvPct}% financiado)`;
  }
  document.getElementById('kpi-max-price').textContent = formatEur(res.recommendedMaxPrice);
  document.getElementById('kpi-est-quota').textContent = `Cuota est.: ${formatEur(res.estimatedMonthlyPayment)}/mes (${formatPctEs(res.debtRatioPct)})`;
  document.getElementById('kpi-by-income').textContent = formatEur(res.maxPriceByIncome);
  document.getElementById('kpi-max-quota').textContent = `Cuota máx.: ${formatEur(res.maxMonthlyQuota)}/mes`;
  document.getElementById('kpi-by-savings').textContent = formatEur(res.maxPriceBySavings);
  document.getElementById('kpi-savings-gap').textContent =
    res.extraSavingsForIncomeCeiling > 0
      ? `Faltan ${formatEur(res.extraSavingsForIncomeCeiling)} para igualar ingresos`
      : 'Tus ahorros superan el mínimo al ' + res.maxLtvPct + '%: podrías aportar más entrada';

  setPrintInputsSummary([
    res.ccaaName,
    res.propertyType === 'obra-nueva' ? 'Obra nueva' : '2.ª mano',
    `Ingresos ${formatEur(values.monthlyNetIncome)}/mes`,
    `Ahorros ${formatEur(values.availableSavings)}`,
    `Esfuerzo máx. ${values.maxEffortPct}%`,
    `LTV ${res.maxLtvPct}% · TIN ${formatPctEs(values.interestRate, 2)} · ${values.years} años`,
  ]);

  const badge = document.getElementById('res-limiting-badge');
  if (badge) {
    badge.className = 'pill';
    if (res.limitingFactor === 'ahorros') {
      badge.classList.add('is-warn');
      badge.textContent = 'Limitado por ahorros';
    } else if (res.limitingFactor === 'ingresos') {
      badge.classList.add('is-primary');
      badge.textContent = 'Limitado por ingresos';
    } else {
      badge.classList.add('is-good');
      badge.textContent = 'Ingresos y ahorros equilibrados';
    }
  }

  renderBreakdownRows('effort-breakdown', [
    { label: `Comunidad Autónoma (${res.ccaaName})`, value: res.propertyType === 'obra-nueva' ? 'Obra nueva' : 'Segunda mano' },
    { label: `Hipoteca recomendada (${res.maxLtvPct}% LTV)`, value: formatEur(res.recommendedMortgage) },
    { label: `Entrada (${100 - res.maxLtvPct}% del precio)`, value: formatEur(res.recommendedDownPayment) },
    { label: 'Impuestos y gastos de compra estimados', value: formatEur(res.recommendedPurchaseCosts) },
    { label: 'Total ahorros requeridos para esa compra', value: formatEur(res.recommendedCashRequired), total: true, tone: 'positive' },
  ]);
}

function syncCcaaRankingView() {
  const form = document.getElementById('calc-form');
  const tbody = document.getElementById('ccaa-ranking-body');
  if (!form || !tbody) return;
  const values = readFormValues(form);
  const price = Math.max(0, Number(values.price) || 0);
  const propertyType = values.propertyType === 'obra-nueva' ? 'obra-nueva' : 'segunda-mano';
  const hasMortgage = Boolean(values.hasMortgage);

  setPrintInputsSummary([
    `Precio ${formatEur(price)}`,
    propertyType === 'obra-nueva' ? 'Obra nueva (IVA/IGIC/IPSI + AJD)' : '2.ª mano (ITP general)',
    hasMortgage ? 'Con tasación hipoteca' : 'Sin tasación hipoteca',
  ]);

  if (price <= 0) {
    document.getElementById('rank-cheapest-name').textContent = '—';
    document.getElementById('rank-cheapest-val').textContent = 'Introduce un precio > 0 €';
    document.getElementById('rank-priciest-name').textContent = '—';
    document.getElementById('rank-priciest-val').textContent = 'Introduce un precio > 0 €';
    document.getElementById('rank-spread-val').textContent = '0 €';
    document.getElementById('rank-spread-sub').textContent = 'Sin precio de compraventa';
    tbody.innerHTML = '<tr><td colspan="6" class="muted">Introduce un precio de vivienda superior a 0 € para calcular el ranking.</td></tr>';
    return;
  }

  const ranked = SORTED_CCAA_ENTRIES.map(([slug, info]) => {
    const res = calculatePurchaseCosts({
      ccaa: slug,
      propertyType,
      buyerProfile: 'general',
      price,
      hasMortgage,
      mortgageLtvPct: 80,
    });
    return { slug, info, res };
  }).sort((a, b) => a.res.totalTaxes - b.res.totalTaxes || a.info.name.localeCompare(b.info.name, 'es'));

  const minTax = ranked[0].res.totalTaxes;
  const maxTax = ranked[ranked.length - 1].res.totalTaxes;
  const cheapestTies = ranked.filter((x) => x.res.totalTaxes === minTax);
  const priciestTies = ranked.filter((x) => x.res.totalTaxes === maxTax);
  const formatTie = (list) =>
    list.length <= 2 ? list.map((x) => x.info.name).join(' y ') : `${list[0].info.name} y ${list.length - 1} más`;
  const spread = maxTax - minTax;

  document.getElementById('rank-cheapest-name').textContent = formatTie(cheapestTies);
  document.getElementById('rank-cheapest-val').textContent = `${formatEur(minTax)} en impuestos`;
  document.getElementById('rank-priciest-name').textContent = formatTie(priciestTies);
  document.getElementById('rank-priciest-val').textContent = `${formatEur(maxTax)} en impuestos`;
  document.getElementById('rank-spread-val').textContent = formatEur(spread);
  document.getElementById('rank-spread-sub').textContent = `Para una vivienda de ${formatEur(price)}`;

  let currentRank = 1;
  tbody.innerHTML = ranked
    .map(({ slug, info, res }, idx) => {
      if (idx > 0 && res.totalTaxes > ranked[idx - 1].res.totalTaxes) {
        currentRank = idx + 1;
      }
      const taxDesc = `${res.primaryTaxName} ${formatPctEs(res.primaryEffectiveRate, 2)}${res.ajdAmount > 0 ? ` + AJD ${formatPctEs(res.ajdRateApplied, 2)}` : ''}`;
      const diff = res.totalTaxes === minTax ? 'Mínimo' : `+${formatEur(res.totalTaxes - minTax)}`;
      return `
        <tr>
          <td class="tabular"><span class="rank-badge${currentRank <= 3 ? ' is-top' : ''}">#${currentRank}</span></td>
          <td><a href="/comunidades/${slug}/"><strong>${info.name}</strong></a></td>
          <td class="tabular">${taxDesc}</td>
          <td class="tabular"><strong>${formatEur(res.totalTaxes)}</strong></td>
          <td class="tabular">${formatEur(res.totalPurchaseExpenses)} (${formatPctEs(res.expensePctOverPrice)})</td>
          <td class="tabular">${diff}</td>
        </tr>`;
    })
    .join('');
}

function bindCalculator(calcType) {
  const form = document.getElementById('calc-form');
  if (!form) return;

  const presetsMap =
    calcType === 'purchase' ? PURCHASE_PRESETS : calcType === 'rental' ? RENTAL_PRESETS : calcType === 'mortgage' ? MORTGAGE_PRESETS : null;

  const syncFn =
    calcType === 'purchase'
      ? syncPurchaseView
      : calcType === 'rental'
        ? syncRentalView
        : calcType === 'mortgage'
          ? syncMortgageView
          : calcType === 'ccaa-ranking'
            ? syncCcaaRankingView
            : syncEffortView;

  const defaultValues = readFormValues(form);
  const hashValues = readHashParams();
  const queryValues = readQueryParams();
  const hasHash = Object.keys(hashValues).length > 0;
  const hasQuery = Object.keys(queryValues).length > 0;

  if (hasHash) {
    applyFormValues(form, hashValues);
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch (e) {}
  } else if (hasQuery) {
    applyFormValues(form, queryValues);
  } else if (calcType === 'rental') {
    try {
      const transferred = sessionStorage.getItem('pn_transfer_rental');
      if (transferred) {
        applyFormValues(form, JSON.parse(transferred));
        sessionStorage.removeItem('pn_transfer_rental');
      }
    } catch (e) {}
  }

  const transferBtn = document.getElementById('transfer-rental-btn');
  if (transferBtn) {
    transferBtn.addEventListener('click', () => {
      try {
        if (transferBtn.dataset.transferPayload) {
          sessionStorage.setItem('pn_transfer_rental', transferBtn.dataset.transferPayload);
        }
      } catch (e) {}
    });
  }

  const defaultCcaa = document.body.getAttribute('data-default-ccaa');
  if (defaultCcaa && !hashValues.ccaa && !queryValues.ccaa) {
    applyFormValues(form, { ccaa: defaultCcaa });
  }

  form.addEventListener('input', syncFn);
  form.addEventListener('change', syncFn);

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!presetsMap) return;
      const key = btn.getAttribute('data-preset');
      const preset = presetsMap[key];
      if (!preset) return;
      document.querySelectorAll('[data-preset]').forEach((b) => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      applyFormValues(form, preset);
      syncFn();
    });
  });

  const resetBtn = document.getElementById('reset-btn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      applyFormValues(form, defaultValues);
      document.querySelectorAll('[data-preset]').forEach((b) => b.classList.remove('is-selected'));
      syncFn();
      showToast('Valores restablecidos');
    });
  }

  const copyBtn = document.getElementById('copy-link-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const shareUrl = buildShareUrl(readFormValues(form));
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Enlace con tus datos copiado');
      } catch (err) {
        window.history.replaceState(null, '', shareUrl);
        showToast('URL actualizada en la barra de direcciones');
      }
    });
  }

  const printBtn = document.getElementById('print-pdf-btn');
  if (printBtn) {
    printBtn.addEventListener('click', () => {
      window.print();
    });
  }

  syncFn();
}

document.addEventListener('DOMContentLoaded', () => {
  initThemeAndNav();
  const calcType = document.body.getAttribute('data-calculator');
  if (['purchase', 'rental', 'mortgage', 'effort', 'ccaa-ranking'].includes(calcType)) {
    bindCalculator(calcType);
  }
});
