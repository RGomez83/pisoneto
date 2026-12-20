/* PisoNeto Side Panel UI — bundled with src/data/taxes.mjs & src/lib/calculators.mjs */

const SP_STORAGE_STATE = 'pn_sp_state_v1';
const SP_STORAGE_SAVED = 'pn_sp_saved_v1';
const SP_STORAGE_THEME = 'pn_sp_theme_v1';
const SP_MAX_SAVED = 5;

const SP_DEFAULTS = {
  activeTab: 'compra',
  ccaa: 'cataluna',
  propertyType: 'segunda-mano',
  buyerProfile: 'general',
  price: 220000,
  cadastralRefValue: 0,
  renovationBudget: 8000,
  agencyFeePct: 0,
  hasMortgage: true,
  mortgageLtvPct: 80,
  mortgageTin: 2.85,
  mortgageYears: 25,
  mode: 'tradicional',
  monthlyRent: 1150,
  rooms: 4,
  rentPerRoom: 420,
  occupancyMonths: 11.5,
  communityMonthly: 65,
  ibiAnnual: 480,
  homeInsuranceAnnual: 260,
  defaultInsurancePct: 4,
  maintenancePct: 5,
  utilitiesMonthly: 180,
  irpfReductionPct: 50,
  irpfMarginalRate: 30,
  targetNetYieldPct: 6,
};

const SP_EUR_INT = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });
const SP_EUR_DEC = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

function spFmtEur(val, decimals = false) {
  const n = Number.isFinite(val) ? val : 0;
  return `${decimals ? SP_EUR_DEC.format(n) : SP_EUR_INT.format(Math.round(n))} €`;
}

function spFmtPct(val, decimals = 1) {
  const n = Number.isFinite(val) ? val : 0;
  return `${n.toFixed(decimals).replace('.', ',')}%`;
}

function spEscapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function spReadStorage(keys, cb) {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(keys, (res) => cb(res || {}));
    return;
  }
  const out = {};
  for (const k of keys) {
    try {
      const raw = localStorage.getItem(k);
      if (raw !== null) out[k] = JSON.parse(raw);
    } catch (e) {}
  }
  cb(out);
}

function spWriteStorage(obj) {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set(obj);
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  }
}

let spState = { ...SP_DEFAULTS };
let spSaved = [];
let spLastCalc = { purchase: null, rental: null, monthlyQuota: 0 };

function spShowToast(msg) {
  const el = document.getElementById('sp-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-visible');
  clearTimeout(spShowToast._t);
  spShowToast._t = setTimeout(() => el.classList.remove('is-visible'), 2200);
}

function spPopulateSelects() {
  const ccaaSel = document.getElementById('sp-ccaa');
  if (ccaaSel) {
    ccaaSel.innerHTML = SORTED_CCAA_ENTRIES.map(
      ([slug, info]) => `<option value="${slug}">${spEscapeHtml(info.name)} (ITP ${spEscapeHtml(info.itpDisplay)})</option>`
    ).join('');
  }

  const redSel = document.getElementById('sp-irpfReductionPct');
  if (redSel) {
    redSel.innerHTML = IRPF_REDUCTIONS.map(
      (item) => `<option value="${item.value}">${spEscapeHtml(item.label)}</option>`
    ).join('');
  }

  const margSel = document.getElementById('sp-irpfMarginalRate');
  if (margSel) {
    margSel.innerHTML = IRPF_MARGINAL_BRACKETS.map(
      (item) => `<option value="${item.value}">${spEscapeHtml(item.label)}</option>`
    ).join('');
  }
}

function spApplyStateToForms() {
  const fieldIds = Object.keys(SP_DEFAULTS).filter((k) => k !== 'activeTab');
  for (const key of fieldIds) {
    const el = document.getElementById(`sp-${key}`);
    if (!el) continue;
    if (el.type === 'checkbox') {
      el.checked = Boolean(spState[key]);
    } else {
      el.value = String(spState[key]);
    }
  }
}

function spReadFormsToState() {
  const fieldIds = Object.keys(SP_DEFAULTS).filter((k) => k !== 'activeTab');
  for (const key of fieldIds) {
    const el = document.getElementById(`sp-${key}`);
    if (!el) continue;
    if (el.type === 'checkbox') {
      spState[key] = el.checked;
    } else if (el.type === 'number' || key === 'irpfReductionPct' || key === 'irpfMarginalRate') {
      const parsed = parseFloat(el.value);
      spState[key] = Number.isFinite(parsed) ? parsed : 0;
    } else {
      spState[key] = el.value;
    }
  }
}

function spRenderBar(barId, legendId, segments) {
  const bar = document.getElementById(barId);
  const legend = document.getElementById(legendId);
  if (!bar || !legend) return;
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  if (total <= 0) {
    bar.innerHTML = '';
    legend.innerHTML = '';
    return;
  }
  const active = segments.filter((s) => s.value > 0);
  bar.innerHTML = active
    .map((s) => `<div class="sp-bar-seg ${s.cls}" style="width:${((s.value / total) * 100).toFixed(2)}%"></div>`)
    .join('');
  legend.innerHTML = active
    .map((s) => `<span class="sp-legend-item"><i class="sp-dot ${s.cls}"></i>${spEscapeHtml(s.label)}</span>`)
    .join('');
}

function spComputeScenario(st) {
  const purchase = calculatePurchaseCosts({
    ccaa: st.ccaa,
    propertyType: st.propertyType,
    buyerProfile: st.buyerProfile,
    price: st.price,
    cadastralRefValue: st.cadastralRefValue,
    renovationBudget: st.renovationBudget,
    agencyFeePct: st.agencyFeePct,
    hasMortgage: st.hasMortgage,
    mortgageLtvPct: st.mortgageLtvPct,
  });

  const monthlyQuota =
    purchase.hasMortgage && purchase.mortgageAmount > 0
      ? monthlyAnnuityPayment(purchase.mortgageAmount, st.mortgageTin, Math.max(1, st.mortgageYears) * 12)
      : 0;

  const rental = calculateRentalYield({
    mode: st.mode,
    purchasePrice: purchase.price,
    purchaseCosts: Math.round(purchase.totalPurchaseExpenses),
    renovationCost: Math.round(purchase.renovationBudget),
    monthlyRent: st.monthlyRent,
    rooms: st.rooms,
    rentPerRoom: st.rentPerRoom,
    occupancyMonths: st.occupancyMonths,
    communityMonthly: st.communityMonthly,
    ibiAnnual: st.ibiAnnual,
    homeInsuranceAnnual: st.homeInsuranceAnnual,
    defaultInsurancePct: st.defaultInsurancePct,
    maintenancePct: st.maintenancePct,
    utilitiesMonthly: st.mode === 'habitaciones' ? st.utilitiesMonthly : 0,
    hasMortgage: purchase.hasMortgage,
    mortgageAmount: Math.round(purchase.mortgageAmount),
    mortgageTin: st.mortgageTin,
    mortgageYears: st.mortgageYears,
    irpfReductionPct: st.irpfReductionPct,
    irpfMarginalRate: st.irpfMarginalRate,
    targetNetYieldPct: st.targetNetYieldPct,
  });

  return { purchase, rental, monthlyQuota };
}

function spUpdateWebCta() {
  const link = document.getElementById('sp-open-web');
  if (!link || !spLastCalc.purchase) return;
  const p = spLastCalc.purchase;
  if (spState.activeTab === 'compra') {
    const params = new URLSearchParams({
      ccaa: spState.ccaa,
      propertyType: spState.propertyType,
      buyerProfile: spState.buyerProfile,
      price: String(spState.price),
      cadastralRefValue: String(spState.cadastralRefValue),
      renovationBudget: String(spState.renovationBudget),
      agencyFeePct: String(spState.agencyFeePct),
      hasMortgage: String(spState.hasMortgage),
      mortgageLtvPct: String(spState.mortgageLtvPct),
    });
    link.href = `https://pisoneto.com/gastos-compra-vivienda/#${params.toString()}`;
    link.textContent = 'Ver gastos e impuestos en pisoneto.com ↗';
  } else {
    const params = new URLSearchParams({
      mode: spState.mode,
      purchasePrice: String(p.price),
      purchaseCosts: String(Math.round(p.totalPurchaseExpenses)),
      renovationCost: String(Math.round(p.renovationBudget)),
      monthlyRent: String(spState.monthlyRent),
      rooms: String(spState.rooms),
      rentPerRoom: String(spState.rentPerRoom),
      occupancyMonths: String(spState.occupancyMonths),
      communityMonthly: String(spState.communityMonthly),
      ibiAnnual: String(spState.ibiAnnual),
      homeInsuranceAnnual: String(spState.homeInsuranceAnnual),
      defaultInsurancePct: String(spState.defaultInsurancePct),
      maintenancePct: String(spState.maintenancePct),
      utilitiesMonthly: String(spState.mode === 'habitaciones' ? spState.utilitiesMonthly : 0),
      otherAnnual: '0',
      hasMortgage: String(p.hasMortgage),
      mortgageAmount: String(Math.round(p.mortgageAmount)),
      mortgageTin: String(spState.mortgageTin),
      mortgageYears: String(spState.mortgageYears),
      irpfReductionPct: String(spState.irpfReductionPct),
      irpfMarginalRate: String(spState.irpfMarginalRate),
      buildingValueRatio: '70',
      targetNetYieldPct: String(spState.targetNetYieldPct),
    });
    link.href = `https://pisoneto.com/rentabilidad-alquiler/#${params.toString()}`;
    link.textContent = 'Ver análisis completo en pisoneto.com ↗';
  }
}

function spRenderAll() {
  const { purchase, rental, monthlyQuota } = spComputeScenario(spState);
  spLastCalc = { purchase, rental, monthlyQuota };

  // Header price pill
  const activePrice = document.getElementById('sp-active-price-label');
  if (activePrice) {
    activePrice.textContent = `${purchase.ccaaName} · ${spFmtEur(purchase.price)}`;
  }

  // Toggle mortgage & mode fields
  document.querySelectorAll('[data-sp-mortgage]').forEach((el) => {
    el.hidden = !spState.hasMortgage;
  });
  document.querySelectorAll('[data-sp-mode]').forEach((el) => {
    el.hidden = el.getAttribute('data-sp-mode') !== spState.mode;
  });

  // --- TAB 1: COMPRA + HIPOTECA ---
  document.getElementById('sp-compra-badge').textContent = `${purchase.ccaaName} · ${purchase.propertyType === 'obra-nueva' ? 'Obra nueva' : '2ª mano'}`;
  document.getElementById('sp-compra-pct-pill').textContent = `${spFmtPct(purchase.expensePctOverPrice)} gastos`;
  document.getElementById('sp-kpi-expenses').textContent = spFmtEur(purchase.totalPurchaseExpenses);
  document.getElementById('sp-kpi-cash').textContent = spFmtEur(purchase.cashRequired);
  document.getElementById('sp-kpi-quota').textContent = purchase.hasMortgage ? `${spFmtEur(monthlyQuota)}/mes` : 'Al contado';
  document.getElementById('sp-kpi-total').textContent = spFmtEur(purchase.totalAcquisitionCost);
  document.getElementById('sp-loan-display').textContent = spFmtEur(purchase.mortgageAmount);

  spRenderBar('sp-compra-bar', 'sp-compra-legend', [
    { label: 'Entrada', value: purchase.downPayment, cls: 'c-navy' },
    { label: 'Impuestos', value: purchase.totalTaxes, cls: 'c-rose' },
    { label: 'Escritura', value: purchase.totalFormalities, cls: 'c-amber' },
    { label: 'Reforma/Ag.', value: purchase.renovationBudget + purchase.agencyFeeAmount, cls: 'c-emerald' },
  ]);

  const compraRows = [
    [`Base imponible${purchase.cadastralAdjustmentApplied ? ' (Catastro)' : ''}`, spFmtEur(purchase.taxBase)],
    [`${purchase.primaryTaxName} (${spFmtPct(purchase.primaryEffectiveRate, 2)})`, spFmtEur(purchase.primaryTaxAmount)],
  ];
  if (purchase.ajdAmount > 0) {
    compraRows.push([`AJD Obra Nueva (${spFmtPct(purchase.ajdRateApplied, 2)})`, spFmtEur(purchase.ajdAmount)]);
  }
  compraRows.push(
    ['Notaría + Registro + Gestoría', spFmtEur(purchase.notaryCost + purchase.registryCost + purchase.gestoriaCost)]
  );
  if (purchase.appraisalCost > 0) compraRows.push(['Tasación hipoteca', spFmtEur(purchase.appraisalCost)]);
  if (purchase.agencyFeeAmount > 0) compraRows.push(['Agencia comprador (IVA incl.)', spFmtEur(purchase.agencyFeeAmount)]);
  compraRows.push(['Ahorro inicial total', spFmtEur(purchase.cashRequired), true]);

  document.getElementById('sp-compra-rows').innerHTML = compraRows
    .map(([l, v, isTot]) => `<tr class="${isTot ? 'is-total' : ''}"><td>${spEscapeHtml(l)}</td><td class="tabular">${spEscapeHtml(v)}</td></tr>`)
    .join('');

  const noteEl = document.getElementById('sp-compra-note');
  if (noteEl) {
    noteEl.textContent =
      spState.buyerProfile === 'reducido'
        ? `${purchase.ccaaNotes} Tipo reducido orientativo: ${purchase.itpReducedNote}`
        : purchase.ccaaNotes;
  }

  // --- TAB 2: ALQUILER + IRPF ---
  const syncNote = document.getElementById('sp-rental-sync-note');
  if (syncNote) {
    syncNote.textContent = purchase.hasMortgage
      ? `Compra ${spFmtEur(purchase.price)} · Gastos ${spFmtEur(purchase.totalPurchaseExpenses)} · Hipoteca ${spFmtEur(purchase.mortgageAmount)}`
      : `Compra al contado ${spFmtEur(purchase.price)} · Gastos ${spFmtEur(purchase.totalPurchaseExpenses)}`;
  }

  const isRooms = spState.mode === 'habitaciones';
  document.getElementById('sp-alquiler-subtitle').textContent = isRooms
    ? `${spState.rooms} hab × ${spFmtEur(spState.rentPerRoom)} · IRPF 2026`
    : `Vivienda completa · ${spFmtEur(spState.monthlyRent)}/mes`;

  document.getElementById('sp-kpi-net-post').textContent = spFmtPct(rental.netYieldPostTaxPct);
  const cfEl = document.getElementById('sp-kpi-cf');
  cfEl.textContent = `${rental.cashflowPostTaxMonthly >= 0 ? '+' : ''}${spFmtEur(rental.cashflowPostTaxMonthly)}/mes`;
  cfEl.className = `sp-kpi-val tabular ${rental.cashflowPostTaxMonthly >= 0 ? 'is-positive' : 'is-negative'}`;
  document.getElementById('sp-kpi-gross').textContent = spFmtPct(rental.grossYieldPct);
  document.getElementById('sp-kpi-roce').textContent =
    rental.roceCashOnCashPct === null ? 'N/A' : spFmtPct(rental.roceCashOnCashPct);

  const pill = document.getElementById('sp-rental-pill');
  pill.className = 'sp-pill';
  if (rental.netYieldPostTaxPct >= 5.5 && rental.cashflowPostTaxMonthly >= 0) {
    pill.classList.add('is-good');
    pill.textContent = 'Operación atractiva';
  } else if (rental.cashflowPostTaxMonthly < 0) {
    pill.classList.add('is-bad');
    pill.textContent = 'Cashflow negativo';
  } else {
    pill.classList.add('is-warn');
    pill.textContent = 'Rentabilidad moderada';
  }

  spRenderBar('sp-rental-bar', 'sp-rental-legend', [
    { label: 'Cashflow', value: Math.max(0, rental.cashflowPostTaxAnnual), cls: 'c-emerald' },
    { label: 'Hipoteca', value: rental.annualMortgage, cls: 'c-navy' },
    { label: 'OPEX', value: rental.totalOpexAnnual, cls: 'c-amber' },
    { label: 'IRPF', value: rental.annualIrpfTax, cls: 'c-rose' },
  ]);

  const roomsBox = document.getElementById('sp-rooms-callout');
  if (roomsBox) {
    roomsBox.hidden = !isRooms;
    if (isRooms && rental.roomsIrpfComparison) {
      const c = rental.roomsIrpfComparison;
      roomsBox.innerHTML = `
        <strong>Habitaciones: impacto IRPF (0% vs 50%)</strong>
        <div class="sp-callout-cols">
          <div class="sp-callout-cell"><span>Sin reducción (0% temp.)</span><b class="tabular">${spFmtEur(c.cashflowMonthlyAt0)}/mes · ${spFmtPct(c.netYieldPostAt0)}</b></div>
          <div class="sp-callout-cell"><span>Con 50% (habitual LAU)</span><b class="tabular">${spFmtEur(c.cashflowMonthlyAt50)}/mes · ${spFmtPct(c.netYieldPostAt50)}</b></div>
        </div>`;
    }
  }

  const offerStrip = document.getElementById('sp-offer-strip');
  if (offerStrip) {
    const gapMsg =
      rental.offerGap > 0
        ? `negociar <strong>-${spFmtEur(rental.offerGap)}</strong>`
        : '<strong>ya cumple objetivo</strong>';
    offerStrip.innerHTML = `Precio máx. para <strong>${spFmtPct(rental.targetNetYieldPct)}</strong> neto pre-IRPF: <strong class="tabular">${spFmtEur(rental.maxOfferPrice)}</strong> (${gapMsg}).`;
  }

  const rentalRows = [
    ['Inversión total (compra+gastos+ref.)', spFmtEur(rental.totalInvestment)],
    [`Ingresos efectivos (${rental.occupancyMonths} mes)`, `${spFmtEur(rental.effectiveAnnualRent)}/año`],
    ['Gastos anuales (OPEX)', `-${spFmtEur(rental.totalOpexAnnual)}/año`],
    ['NOI anual', `${spFmtEur(rental.noiAnnual)}/año`],
    ['Hipoteca anual', `-${spFmtEur(rental.annualMortgage)}/año`],
    [`IRPF est. (red. ${spState.irpfReductionPct}%, amort. 3% orient.)`, `-${spFmtEur(rental.annualIrpfTax)}/año`],
    ['Cashflow neto anual', `${spFmtEur(rental.cashflowPostTaxAnnual)}/año`, true],
  ];
  document.getElementById('sp-rental-rows').innerHTML = rentalRows
    .map(([l, v, isTot]) => `<tr class="${isTot ? 'is-total' : ''}"><td>${spEscapeHtml(l)}</td><td class="tabular">${spEscapeHtml(v)}</td></tr>`)
    .join('');

  const stressEl = document.getElementById('sp-stress-grid');
  if (stressEl && rental.stressTest) {
    const s = rental.stressTest;
    stressEl.innerHTML = `
      <div class="sp-stress-cell"><span>+1% TIN</span><strong class="tabular">${spFmtEur(s.ratePlus1Pct)}/m</strong></div>
      <div class="sp-stress-cell"><span>-1 mes vac.</span><strong class="tabular">${spFmtEur(s.minus1Month)}/m</strong></div>
      <div class="sp-stress-cell"><span>Ambos</span><strong class="tabular">${spFmtEur(s.combined)}/m</strong></div>`;
  }

  spRenderSavedList();
  spUpdateWebCta();
}

function spRenderSavedList() {
  const countEl = document.getElementById('sp-saved-count');
  if (countEl) countEl.textContent = String(spSaved.length);

  const container = document.getElementById('sp-saved-list');
  if (!container) return;

  if (spSaved.length === 0) {
    container.innerHTML = `
      <div class="sp-empty-card">
        <p>Todavía no has guardado ningún piso. Mientras miras anuncios, guarda hasta 5 pisos aquí para compararlos en local por rentabilidad neta o cashflow.</p>
        <button type="button" class="sp-mini-btn is-primary" id="sp-empty-save-btn">+ Guardar piso actual</button>
      </div>`;
    const btn = document.getElementById('sp-empty-save-btn');
    if (btn) btn.addEventListener('click', spOpenSaveForm);
    return;
  }

  const sortBy = document.getElementById('sp-sort-saved')?.value || 'netYield';
  const enriched = spSaved.map((item) => {
    const calc = spComputeScenario(item.state);
    return { item, calc };
  });

  enriched.sort((a, b) => {
    if (sortBy === 'cashflow') return b.calc.rental.cashflowPostTaxMonthly - a.calc.rental.cashflowPostTaxMonthly;
    if (sortBy === 'cashRequired') return a.calc.purchase.cashRequired - b.calc.purchase.cashRequired;
    return b.calc.rental.netYieldPostTaxPct - a.calc.rental.netYieldPostTaxPct;
  });

  container.innerHTML = enriched
    .map(({ item, calc }, idx) => {
      const p = calc.purchase;
      const r = calc.rental;
      const cfSign = r.cashflowPostTaxMonthly >= 0 ? '+' : '';
      return `
        <article class="sp-prop-card ${idx === 0 ? 'is-winner' : ''}">
          <div class="sp-prop-head">
            <div>
              <div class="sp-prop-title">${spEscapeHtml(item.name)}</div>
              <div class="sp-prop-sub">${spEscapeHtml(p.ccaaName)} · ${spFmtEur(p.price)} · ${item.state.mode === 'habitaciones' ? 'Habitaciones' : 'Tradicional'}</div>
            </div>
            ${idx === 0 ? '<span class="sp-pill is-good">#1 Mejor</span>' : `<span class="sp-pill">#${idx + 1}</span>`}
          </div>
          <div class="sp-prop-metrics">
            <div class="sp-prop-metric">
              <span>Neta IRPF</span>
              <strong class="tabular">${spFmtPct(r.netYieldPostTaxPct)}</strong>
            </div>
            <div class="sp-prop-metric">
              <span>Cashflow</span>
              <strong class="tabular">${cfSign}${spFmtEur(r.cashflowPostTaxMonthly)}/m</strong>
            </div>
            <div class="sp-prop-metric">
              <span>Ahorro req.</span>
              <strong class="tabular">${spFmtEur(p.cashRequired)}</strong>
            </div>
          </div>
          <div class="sp-prop-actions">
            <button type="button" class="sp-mini-btn is-primary" data-load-id="${spEscapeHtml(item.id)}">Cargar</button>
            <button type="button" class="sp-mini-btn is-danger" data-del-id="${spEscapeHtml(item.id)}">Eliminar</button>
          </div>
        </article>`;
    })
    .join('');

  container.querySelectorAll('[data-load-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = spSaved.find((x) => x.id === btn.getAttribute('data-load-id'));
      if (!found) return;
      spState = { ...SP_DEFAULTS, ...found.state, activeTab: 'alquiler' };
      spApplyStateToForms();
      spSwitchTab('alquiler');
      spWriteStorage({ [SP_STORAGE_STATE]: spState });
      spRenderAll();
      spShowToast(`Cargado: ${found.name}`);
    });
  });

  container.querySelectorAll('[data-del-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-del-id');
      spSaved = spSaved.filter((x) => x.id !== id);
      spWriteStorage({ [SP_STORAGE_SAVED]: spSaved });
      spRenderSavedList();
      spShowToast('Piso eliminado');
    });
  });
}

function spSwitchTab(tabName) {
  spState.activeTab = tabName;
  document.querySelectorAll('.sp-tab').forEach((btn) => {
    const active = btn.getAttribute('data-tab') === tabName;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.sp-tab-view').forEach((view) => {
    view.hidden = view.getAttribute('data-view') !== tabName;
  });
  spWriteStorage({ [SP_STORAGE_STATE]: spState });
  spUpdateWebCta();
}

function spOpenSaveForm() {
  const form = document.getElementById('sp-save-form');
  const input = document.getElementById('sp-save-name');
  if (!form || !input) return;
  if (spSaved.length >= SP_MAX_SAVED) {
    spShowToast('Máximo 5 pisos guardados. Elimina uno en Mis pisos.');
    spSwitchTab('comparar');
    return;
  }
  const regionName = CCAA_TAXES[spState.ccaa]?.name || 'Piso';
  const kPrice = Math.round(spState.price / 1000);
  input.value = `${regionName} ${kPrice}k €`;
  form.hidden = false;
  input.focus();
  input.select();
}

function spApplyTheme(theme) {
  const btn = document.getElementById('sp-theme-btn');
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
    if (btn) btn.textContent = '☀';
  } else {
    document.documentElement.removeAttribute('data-theme');
    if (btn) btn.textContent = '☾';
  }
}

function spInit() {
  spPopulateSelects();

  spReadStorage([SP_STORAGE_STATE, SP_STORAGE_SAVED, SP_STORAGE_THEME], (stored) => {
    if (stored[SP_STORAGE_STATE] && typeof stored[SP_STORAGE_STATE] === 'object') {
      spState = { ...SP_DEFAULTS, ...stored[SP_STORAGE_STATE] };
    }
    if (Array.isArray(stored[SP_STORAGE_SAVED])) {
      spSaved = stored[SP_STORAGE_SAVED].slice(0, SP_MAX_SAVED);
    }
    spApplyTheme(stored[SP_STORAGE_THEME] || 'light');
    spApplyStateToForms();
    spSwitchTab(spState.activeTab || 'compra');
    spRenderAll();
  });

  // Tab listeners
  document.querySelectorAll('.sp-tab').forEach((btn) => {
    btn.addEventListener('click', () => spSwitchTab(btn.getAttribute('data-tab')));
  });

  // Form listeners
  const handleInput = (e) => {
    const prevMode = spState.mode;
    spReadFormsToState();
    // When switching into habitaciones, default IRPF reduction to 0% (no assumed LAU 50%)
    if (e && e.target && e.target.id === 'sp-mode' && spState.mode !== prevMode) {
      spState.irpfReductionPct = spState.mode === 'habitaciones' ? 0 : 50;
      const redEl = document.getElementById('sp-irpfReductionPct');
      if (redEl) redEl.value = String(spState.irpfReductionPct);
    }
    spWriteStorage({ [SP_STORAGE_STATE]: spState });
    spRenderAll();
  };

  ['form-compra', 'form-alquiler'].forEach((id) => {
    const f = document.getElementById(id);
    if (!f) return;
    f.addEventListener('input', handleInput);
    f.addEventListener('change', handleInput);
  });

  // Sort saved
  const sortSel = document.getElementById('sp-sort-saved');
  if (sortSel) sortSel.addEventListener('change', spRenderSavedList);

  // Save form
  document.getElementById('sp-toggle-save')?.addEventListener('click', spOpenSaveForm);
  document.getElementById('sp-cancel-save')?.addEventListener('click', () => {
    const form = document.getElementById('sp-save-form');
    if (form) form.hidden = true;
  });
  document.getElementById('sp-save-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('sp-save-name');
    const name = (input?.value || '').trim();
    if (!name) return;
    if (spSaved.length >= SP_MAX_SAVED) {
      spShowToast('Máximo 5 pisos guardados');
      return;
    }
    spReadFormsToState();
    spSaved.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      state: { ...spState },
    });
    spWriteStorage({ [SP_STORAGE_SAVED]: spSaved });
    document.getElementById('sp-save-form').hidden = true;
    spRenderSavedList();
    spShowToast(`Guardado: ${name}`);
  });

  // Reset
  document.getElementById('sp-reset-btn')?.addEventListener('click', () => {
    const keepTab = spState.activeTab;
    const keepCcaa = spState.ccaa;
    spState = { ...SP_DEFAULTS, activeTab: keepTab, ccaa: keepCcaa };
    spApplyStateToForms();
    spWriteStorage({ [SP_STORAGE_STATE]: spState });
    spRenderAll();
    spShowToast('Valores restablecidos');
  });

  // Theme
  document.getElementById('sp-theme-btn')?.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const next = isDark ? 'light' : 'dark';
    spApplyTheme(next);
    spWriteStorage({ [SP_STORAGE_THEME]: next });
  });
}

document.addEventListener('DOMContentLoaded', spInit);
