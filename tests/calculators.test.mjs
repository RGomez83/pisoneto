import test from 'node:test';
import assert from 'node:assert/strict';
import { CCAA_TAXES, SORTED_CCAA_ENTRIES } from '../src/data/taxes.mjs';
import {
  calculateMortgage,
  calculateMortgageEffort,
  calculateProgressiveTax,
  calculatePurchaseCosts,
  calculateRentalYield,
} from '../src/lib/calculators.mjs';

test('All 19 Spanish territories (17 CCAA + Ceuta + Melilla) are defined and strictly sorted A-Z', () => {
  assert.equal(Object.keys(CCAA_TAXES).length, 19);
  assert.equal(SORTED_CCAA_ENTRIES.length, 19);
  assert.equal(CCAA_TAXES.canarias.newBuildTaxName, 'IGIC');
  assert.equal(CCAA_TAXES.ceuta.newBuildTaxName, 'IPSI');
  assert.equal(CCAA_TAXES.melilla.newBuildTaxName, 'IPSI');

  const names = Object.values(CCAA_TAXES).map((x) => x.name);
  const sorted = [...names].sort((a, b) => a.localeCompare(b, 'es'));
  assert.deepEqual(names, sorted, 'CCAA_TAXES keys must be in strict Spanish alphabetical order');
});

test('Progressive ITP calculation matches Cataluña brackets accurately', () => {
  const catBrackets = CCAA_TAXES.cataluna.itpBrackets;
  // 500k -> 10% = 50,000
  const low = calculateProgressiveTax(500000, catBrackets);
  assert.equal(low.tax, 50000);
  assert.equal(low.effectiveRate, 10);

  // 800k -> 600k*10% (60k) + 200k*11% (22k) = 82,000 (10.25% effective)
  const mid = calculateProgressiveTax(800000, catBrackets);
  assert.equal(mid.tax, 82000);
  assert.equal(mid.effectiveRate, 10.25);
});

test('Purchase costs calculator handles Catastro reference value, Madrid 6%, and Canarias IGIC', () => {
  // Catastro higher than price -> ITP charged on Catastro
  const cat = calculatePurchaseCosts({
    ccaa: 'cataluna',
    propertyType: 'segunda-mano',
    price: 200000,
    cadastralRefValue: 230000,
    hasMortgage: true,
    mortgageLtvPct: 80,
  });
  assert.equal(cat.taxBase, 230000);
  assert.equal(cat.cadastralAdjustmentApplied, true);
  assert.equal(cat.primaryTaxAmount, 23000);
  assert.equal(cat.mortgageAmount, 160000);
  assert.equal(cat.downPayment, 40000);

  // Madrid 6% ITP
  const mad = calculatePurchaseCosts({
    ccaa: 'madrid',
    propertyType: 'segunda-mano',
    price: 250000,
    hasMortgage: false,
  });
  assert.equal(mad.primaryTaxAmount, 15000);
  assert.equal(mad.ajdAmount, 0);
  assert.equal(mad.appraisalCost, 0);

  // Canarias obra nueva IGIC 7% + AJD 0.75%
  const can = calculatePurchaseCosts({
    ccaa: 'canarias',
    propertyType: 'obra-nueva',
    price: 200000,
    hasMortgage: true,
  });
  assert.equal(can.primaryTaxName, 'IGIC');
  assert.equal(can.primaryTaxAmount, 14000);
  assert.equal(can.ajdAmount, 1500);
  assert.equal(can.totalTaxes, 15500);
});

test('Rental yield calculator computes tradicional vs habitaciones, 3% amortization, and IRPF reduction', () => {
  const trad = calculateRentalYield({
    mode: 'tradicional',
    purchasePrice: 180000,
    purchaseCosts: 20000,
    renovationCost: 0,
    monthlyRent: 1000,
    occupancyMonths: 12,
    communityMonthly: 50,
    ibiAnnual: 400,
    homeInsuranceAnnual: 200,
    defaultInsurancePct: 0,
    maintenancePct: 0,
    utilitiesMonthly: 0,
    otherAnnual: 0,
    hasMortgage: false,
    irpfMarginalRate: 30,
    irpfReductionPct: 50,
    buildingValueRatio: 70,
  });

  // Gross = 12,000; OPEX = 600 + 400 + 200 = 1,200; NOI = 10,800
  assert.equal(trad.grossAnnualRent, 12000);
  assert.equal(trad.totalOpexAnnual, 1200);
  assert.equal(trad.noiAnnual, 10800);
  assert.equal(trad.grossYieldPct, 6);
  assert.equal(trad.netYieldPreTaxPct, 5.4);

  // 3% of (200,000 * 70%) = 4,200 fiscal amortization
  // Net before reduction = 10,800 - 4,200 = 6,600; 50% reduction -> 3,300 taxable -> 30% IRPF = 990
  assert.equal(trad.annualFiscalAmortization, 4200);
  assert.equal(trad.taxableBaseIrpf, 3300);
  assert.equal(trad.annualIrpfTax, 990);

  const rooms = calculateRentalYield({
    mode: 'habitaciones',
    purchasePrice: 180000,
    purchaseCosts: 20000,
    rooms: 4,
    rentPerRoom: 400,
    occupancyMonths: 11,
    utilitiesMonthly: 160,
    irpfMarginalRate: 30,
    irpfReductionPct: 50,
  });
  assert.equal(rooms.monthlyRentBase, 1600);
  assert.equal(rooms.effectiveAnnualRent, 17600);
  assert.ok(rooms.opexBreakdown.utilitiesAnnual === 1920);
});

test('Mortgage simulator handles fija, mixta rate step, and extra prepayment savings', () => {
  const fija = calculateMortgage({
    type: 'fija',
    propertyPrice: 200000,
    loanAmount: 160000,
    years: 25,
    fixedRate: 3.0,
    extraAnnualPayment: 0,
  });
  // Standard monthly payment for 160,000 at 3% / 25 yrs is ~758.74
  assert.ok(Math.abs(fija.phase1MonthlyPayment - 758.74) < 0.2);
  assert.equal(fija.annualSchedule.length, 25);
  assert.equal(fija.annualSchedule[24].endingBalance, 0);
  assert.equal(fija.interestSaved, 0);

  const mixtaPrepay = calculateMortgage({
    type: 'mixta',
    propertyPrice: 240000,
    loanAmount: 192000,
    years: 30,
    fixedRate: 2.2,
    fixedYears: 5,
    euribor: 2.5,
    spread: 0.7,
    extraAnnualPayment: 2400,
    extraMode: 'plazo',
  });
  assert.ok(mixtaPrepay.phase2MonthlyPayment > mixtaPrepay.phase1MonthlyPayment);
  assert.ok(mixtaPrepay.interestSaved > 10000);
  assert.ok(mixtaPrepay.monthsSaved > 48);
});

test('Mortgage effort calculator correctly identifies savings vs income ceiling across CCAA', () => {
  const highIncomeLowSavings = calculateMortgageEffort({
    ccaa: 'cataluna',
    propertyType: 'segunda-mano',
    monthlyNetIncome: 5000,
    otherMonthlyDebts: 0,
    maxEffortPct: 35,
    availableSavings: 55000,
    maxLtvPct: 80,
    interestRate: 2.8,
    years: 30,
  });
  assert.equal(highIncomeLowSavings.limitingFactor, 'ahorros');
  assert.ok(highIncomeLowSavings.maxPriceBySavings < highIncomeLowSavings.maxPriceByIncome);
  assert.ok(highIncomeLowSavings.recommendedCashRequired <= 55005);

  const lowIncomeHighSavings = calculateMortgageEffort({
    ccaa: 'madrid',
    propertyType: 'segunda-mano',
    monthlyNetIncome: 2000,
    otherMonthlyDebts: 200,
    maxEffortPct: 35,
    availableSavings: 200000,
    maxLtvPct: 80,
    interestRate: 3.0,
    years: 25,
  });
  assert.equal(lowIncomeHighSavings.limitingFactor, 'ingresos');
  assert.equal(lowIncomeHighSavings.maxMonthlyQuota, 500);
});

test('Comunidad Valenciana 2026 rules apply 9% ITP up to 1M, 11% full-base above 1M, and 1.4% AJD', () => {
  const val220 = calculatePurchaseCosts({
    ccaa: 'comunidad-valenciana',
    propertyType: 'segunda-mano',
    price: 220000,
    hasMortgage: true,
  });
  assert.equal(val220.primaryTaxName, 'ITP');
  assert.equal(val220.primaryEffectiveRate, 9);
  assert.equal(val220.primaryTaxAmount, 19800);

  const val1000 = calculatePurchaseCosts({
    ccaa: 'comunidad-valenciana',
    propertyType: 'segunda-mano',
    price: 1000000,
    hasMortgage: false,
  });
  assert.equal(val1000.primaryEffectiveRate, 9);
  assert.equal(val1000.primaryTaxAmount, 90000);

  const val1100 = calculatePurchaseCosts({
    ccaa: 'comunidad-valenciana',
    propertyType: 'segunda-mano',
    price: 1100000,
    cadastralRefValue: 1100000,
    hasMortgage: false,
  });
  assert.equal(val1100.primaryEffectiveRate, 11);
  assert.equal(val1100.primaryTaxAmount, 121000);

  const val1200 = calculatePurchaseCosts({
    ccaa: 'comunidad-valenciana',
    propertyType: 'segunda-mano',
    price: 1200000,
    hasMortgage: false,
  });
  assert.equal(val1200.primaryEffectiveRate, 11);
  assert.equal(val1200.primaryTaxAmount, 132000);

  const valNew = calculatePurchaseCosts({
    ccaa: 'comunidad-valenciana',
    propertyType: 'obra-nueva',
    price: 200000,
    hasMortgage: true,
  });
  assert.equal(valNew.primaryTaxAmount, 20000);
  assert.equal(valNew.ajdRateApplied, 1.4);
  assert.equal(valNew.ajdAmount, 2800);
});

test('Cataluna 650k price with 700k Catastro value computes 71000 ITP across progressive brackets', () => {
  const cat = calculatePurchaseCosts({
    ccaa: 'cataluna',
    propertyType: 'segunda-mano',
    price: 650000,
    cadastralRefValue: 700000,
    hasMortgage: false,
  });
  assert.equal(cat.taxBase, 700000);
  assert.equal(cat.primaryTaxAmount, 71000);
  assert.equal(cat.primaryEffectiveRate, 10.14);
});

test('Rental yield computes maxOfferPrice, dual IRPF comparison (0% vs 50%), and stressTest', () => {
  const res = calculateRentalYield({
    mode: 'habitaciones',
    purchasePrice: 185000,
    purchaseCosts: 20500,
    renovationCost: 12000,
    rooms: 4,
    rentPerRoom: 390,
    occupancyMonths: 11,
    communityMonthly: 65,
    ibiAnnual: 480,
    homeInsuranceAnnual: 300,
    defaultInsurancePct: 0,
    maintenancePct: 6,
    utilitiesMonthly: 180,
    otherAnnual: 250,
    hasMortgage: true,
    mortgageAmount: 148000,
    mortgageTin: 3.1,
    mortgageYears: 25,
    irpfMarginalRate: 30,
    irpfReductionPct: 0,
    buildingValueRatio: 70,
    targetNetYieldPct: 6,
  });

  assert.ok(res.maxOfferPrice > 0);
  assert.equal(Math.round((res.purchasePrice - res.maxOfferPrice) * 100) / 100, res.offerGap);
  assert.ok(res.roomsIrpfComparison.cashflowMonthlyAt50 > res.roomsIrpfComparison.cashflowMonthlyAt0);
  assert.ok(res.stressTest.ratePlus1Pct < res.cashflowPostTaxMonthly);
  assert.ok(res.stressTest.minus1Month < res.cashflowPostTaxMonthly);
  assert.ok(res.stressTest.combined < res.stressTest.ratePlus1Pct);
});
