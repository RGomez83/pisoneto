import { CCAA_TAXES } from '../data/taxes.mjs';

function num(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function round2(val) {
  return Math.round((num(val) + Number.EPSILON) * 100) / 100;
}

export function calculateProgressiveTax(base, brackets, mode = 'marginal') {
  const cleanBase = Math.max(0, num(base));
  if (!Array.isArray(brackets) || brackets.length === 0) {
    return { tax: 0, effectiveRate: 0 };
  }

  let tax = 0;
  if (mode === 'threshold') {
    let appliedRate = num(brackets[brackets.length - 1].rate);
    for (const bracket of brackets) {
      const upper = bracket.upTo === Infinity ? Infinity : num(bracket.upTo);
      if (cleanBase <= upper) {
        appliedRate = num(bracket.rate);
        break;
      }
    }
    tax = cleanBase * (appliedRate / 100);
  } else {
    let prevLimit = 0;
    for (const bracket of brackets) {
      const upper = bracket.upTo === Infinity ? Infinity : num(bracket.upTo);
      const rate = num(bracket.rate);
      if (cleanBase <= prevLimit) break;
      const taxableInBracket = Math.min(cleanBase, upper) - prevLimit;
      if (taxableInBracket > 0) {
        tax += taxableInBracket * (rate / 100);
      }
      prevLimit = upper;
    }
  }

  const effectiveRate = cleanBase > 0 ? (tax / cleanBase) * 100 : 0;
  return {
    tax: round2(tax),
    effectiveRate: round2(effectiveRate),
  };
}

export function monthlyAnnuityPayment(principal, annualRatePct, months) {
  const P = Math.max(0, num(principal));
  const n = Math.max(1, Math.round(num(months, 1)));
  const r = num(annualRatePct) / 100 / 12;
  if (P === 0) return 0;
  if (r <= 0) return P / n;
  const factor = Math.pow(1 + r, n);
  return (P * (r * factor)) / (factor - 1);
}

export function maxPrincipalFromPayment(monthlyPayment, annualRatePct, months) {
  const pmt = Math.max(0, num(monthlyPayment));
  const n = Math.max(1, Math.round(num(months, 1)));
  const r = num(annualRatePct) / 100 / 12;
  if (pmt === 0) return 0;
  if (r <= 0) return pmt * n;
  return pmt * ((1 - Math.pow(1 + r, -n)) / r);
}

export function calculatePurchaseCosts(input = {}) {
  const ccaaKey = CCAA_TAXES[input.ccaa] ? input.ccaa : 'madrid';
  const region = CCAA_TAXES[ccaaKey];
  const propertyType = input.propertyType === 'obra-nueva' ? 'obra-nueva' : 'segunda-mano';
  const price = Math.max(0, num(input.price, 200000));
  const cadastralRefValue = Math.max(0, num(input.cadastralRefValue, 0));
  const taxBase = Math.max(price, cadastralRefValue);
  const buyerProfile = input.buyerProfile === 'reducido' ? 'reducido' : 'general';
  const customTaxRate = num(input.customTaxRate, 0);

  let primaryTaxName = 'ITP';
  let primaryTaxAmount = 0;
  let primaryEffectiveRate = 0;
  let ajdAmount = 0;
  let ajdRateApplied = 0;
  let reducedCapExceeded = false;
  let cliffJumpWarning = null;

  if (propertyType === 'segunda-mano') {
    primaryTaxName = 'ITP';
    if (customTaxRate > 0) {
      primaryEffectiveRate = customTaxRate;
      primaryTaxAmount = round2(taxBase * (customTaxRate / 100));
    } else if (buyerProfile === 'reducido') {
      if (region.itpReducedMaxPrice && taxBase > region.itpReducedMaxPrice) {
        reducedCapExceeded = true;
        const progFallback = calculateProgressiveTax(taxBase, region.itpBrackets, region.itpMode || 'marginal');
        primaryTaxAmount = progFallback.tax;
        primaryEffectiveRate = progFallback.effectiveRate;
      } else if (Array.isArray(region.itpReducedBrackets) && region.itpReducedBrackets.length > 0) {
        const progRed = calculateProgressiveTax(taxBase, region.itpReducedBrackets, region.itpReducedMode || 'marginal');
        primaryTaxAmount = progRed.tax;
        primaryEffectiveRate = progRed.effectiveRate;
      } else {
        primaryEffectiveRate = region.itpReducedRate;
        primaryTaxAmount = round2(taxBase * (region.itpReducedRate / 100));
      }
    } else {
      const prog = calculateProgressiveTax(taxBase, region.itpBrackets, region.itpMode || 'marginal');
      primaryTaxAmount = prog.tax;
      primaryEffectiveRate = prog.effectiveRate;
    }

    if (
      customTaxRate <= 0 &&
      (buyerProfile === 'general' || reducedCapExceeded) &&
      region.itpMode === 'threshold' &&
      Array.isArray(region.itpBrackets)
    ) {
      for (const b of region.itpBrackets) {
        if (b.upTo !== Infinity && taxBase > b.upTo && taxBase <= b.upTo * 1.05) {
          cliffJumpWarning = `Aviso art. 56.3 LGT: la base supera por poco el umbral de ${b.upTo.toLocaleString('es-ES')} € con efecto salto sobre toda la base. Confirma con la hacienda autonómica si aplica reducción de oficio del error de salto.`;
          break;
        }
      }
    }
  } else {
    primaryTaxName = region.newBuildTaxName;
    const rate = customTaxRate > 0 ? customTaxRate : region.newBuildTaxRate;
    primaryEffectiveRate = rate;
    primaryTaxAmount = round2(price * (rate / 100));
    ajdRateApplied =
      region.ajdThreshold && taxBase >= region.ajdThreshold.fromInclusive
        ? region.ajdThreshold.rate
        : region.ajdRate;
    ajdAmount = round2(taxBase * (ajdRateApplied / 100));

    if (
      region.ajdThreshold &&
      taxBase >= region.ajdThreshold.fromInclusive &&
      taxBase <= region.ajdThreshold.fromInclusive * 1.02
    ) {
      cliffJumpWarning = `Aviso art. 56.3 LGT: la base está muy cerca del umbral de AJD (${region.ajdThreshold.fromInclusive.toLocaleString('es-ES')} €). Confirma con la administración autonómica si corresponde ajuste por error de salto.`;
    }
  }

  // Standard Spanish notary + registry + gestoría estimates for purchase deed
  // (Mortgage AJD, notary, registry, gestoría are paid by the bank under Ley 5/2019)
  const defaultNotary = price > 0 ? Math.min(1650, Math.max(600, 480 + price * 0.0022)) : 0;
  const defaultRegistry = price > 0 ? Math.min(950, Math.max(380, 260 + price * 0.0014)) : 0;
  const defaultGestoria = price > 0 ? 350 : 0;

  const notaryCost = input.notaryEstimate !== undefined && num(input.notaryEstimate, -1) >= 0
    ? round2(input.notaryEstimate)
    : round2(defaultNotary);
  const registryCost = input.registryEstimate !== undefined && num(input.registryEstimate, -1) >= 0
    ? round2(input.registryEstimate)
    : round2(defaultRegistry);
  const gestoriaCost = input.gestoriaEstimate !== undefined && num(input.gestoriaEstimate, -1) >= 0
    ? round2(input.gestoriaEstimate)
    : round2(defaultGestoria);

  const hasMortgage = Boolean(input.hasMortgage);
  const mortgageLtvPct = hasMortgage ? Math.min(100, Math.max(0, num(input.mortgageLtvPct, 80))) : 0;
  const mortgageAmount = round2(price * (mortgageLtvPct / 100));
  const defaultAppraisal = hasMortgage && price > 0 ? 420 : 0;
  const appraisalCost = hasMortgage
    ? (input.appraisalEstimate !== undefined && num(input.appraisalEstimate, -1) >= 0
        ? round2(input.appraisalEstimate)
        : defaultAppraisal)
    : 0;

  const agencyFeePct = Math.max(0, num(input.agencyFeePct, 0));
  // Real estate agency fee in Spain typically carries 21% IVA if paid by buyer
  const agencyFeeAmount = round2(price * (agencyFeePct / 100) * 1.21);
  const renovationBudget = Math.max(0, num(input.renovationBudget, 0));

  const totalTaxes = round2(primaryTaxAmount + ajdAmount);
  const totalFormalities = round2(notaryCost + registryCost + gestoriaCost + appraisalCost);
  const totalPurchaseExpenses = round2(totalTaxes + totalFormalities + agencyFeeAmount);
  const expensePctOverPrice = price > 0 ? round2((totalPurchaseExpenses / price) * 100) : 0;
  const totalAcquisitionCost = round2(price + totalPurchaseExpenses + renovationBudget);

  const downPayment = round2(Math.max(0, price - mortgageAmount));
  const cashRequired = round2(downPayment + totalPurchaseExpenses + renovationBudget);

  return {
    ccaa: ccaaKey,
    ccaaName: region.name,
    ccaaNotes: region.notes,
    itpReducedNote: region.itpReducedNote,
    reducedCapExceeded,
    reducedMaxPrice: region.itpReducedMaxPrice || null,
    cliffJumpWarning,
    propertyType,
    price: round2(price),
    taxBase: round2(taxBase),
    cadastralAdjustmentApplied:
      cadastralRefValue > price && (propertyType === 'segunda-mano' || ajdRateApplied > 0),
    primaryTaxName,
    primaryEffectiveRate,
    primaryTaxAmount,
    ajdRateApplied,
    ajdAmount,
    totalTaxes,
    notaryCost,
    registryCost,
    gestoriaCost,
    appraisalCost,
    totalFormalities,
    agencyFeeAmount,
    renovationBudget: round2(renovationBudget),
    totalPurchaseExpenses,
    expensePctOverPrice,
    totalAcquisitionCost,
    hasMortgage,
    mortgageLtvPct,
    mortgageAmount,
    downPayment,
    cashRequired,
  };
}

export function calculateRentalYield(input = {}) {
  const mode = input.mode === 'habitaciones' ? 'habitaciones' : 'tradicional';
  const purchasePrice = Math.max(0, num(input.purchasePrice, 165000));
  const purchaseCosts = Math.max(0, num(input.purchaseCosts, 18500));
  const renovationCost = Math.max(0, num(input.renovationCost, 0));
  const totalInvestment = round2(purchasePrice + purchaseCosts + renovationCost);

  const monthlyRentBase =
    mode === 'habitaciones'
      ? Math.max(1, Math.round(num(input.rooms, 3))) * Math.max(0, num(input.rentPerRoom, 380))
      : Math.max(0, num(input.monthlyRent, 900));

  const occupancyMonths = Math.min(12, Math.max(0, num(input.occupancyMonths, 11.5)));
  const grossAnnualRent = round2(monthlyRentBase * 12);
  const effectiveAnnualRent = round2(monthlyRentBase * occupancyMonths);

  const communityAnnual = round2(Math.max(0, num(input.communityMonthly, 0)) * 12);
  const ibiAnnual = round2(Math.max(0, num(input.ibiAnnual, 0)));
  const homeInsuranceAnnual = round2(Math.max(0, num(input.homeInsuranceAnnual, 0)));
  const defaultInsuranceAnnual = round2(effectiveAnnualRent * (Math.max(0, num(input.defaultInsurancePct, 0)) / 100));
  const maintenanceAnnual = round2(effectiveAnnualRent * (Math.max(0, num(input.maintenancePct, 0)) / 100));
  const utilitiesAnnual = round2(Math.max(0, num(input.utilitiesMonthly, 0)) * 12);
  const otherAnnual = round2(Math.max(0, num(input.otherAnnual, 0)));

  const totalOpexAnnual = round2(
    communityAnnual +
      ibiAnnual +
      homeInsuranceAnnual +
      defaultInsuranceAnnual +
      maintenanceAnnual +
      utilitiesAnnual +
      otherAnnual
  );

  const noiAnnual = round2(effectiveAnnualRent - totalOpexAnnual);

  const hasMortgage = Boolean(input.hasMortgage);
  const mortgageAmount = hasMortgage ? Math.max(0, num(input.mortgageAmount, 0)) : 0;
  const mortgageTin = Math.max(0, num(input.mortgageTin, 2.85));
  const mortgageYears = Math.max(1, Math.round(num(input.mortgageYears, 25)));

  const monthlyMortgage = hasMortgage && mortgageAmount > 0
    ? round2(monthlyAnnuityPayment(mortgageAmount, mortgageTin, mortgageYears * 12))
    : 0;
  const annualMortgage = round2(monthlyMortgage * 12);

  // Exact Year 1 interest for fiscal deduction
  let year1Interest = 0;
  if (hasMortgage && mortgageAmount > 0 && mortgageTin > 0) {
    let bal = mortgageAmount;
    const r = mortgageTin / 100 / 12;
    for (let m = 0; m < 12; m++) {
      const interestM = bal * r;
      const principalM = Math.min(bal, monthlyMortgage - interestM);
      year1Interest += interestM;
      bal = Math.max(0, bal - principalM);
    }
  }
  year1Interest = round2(year1Interest);

  // Spanish IRPF fiscal rules (AEAT):
  // 1) Fixed annual costs, interest and 3% building amortization are deductible proportionally to rented period (occupancyMonths / 12).
  // 2) A maintenance provision/reserve is NOT a paid repair expense, so it reduces cashflow but is excluded from IRPF deduction.
  const rentedRatio = occupancyMonths / 12;
  const buildingValueRatio = Math.min(100, Math.max(0, num(input.buildingValueRatio, 70)));
  const amortizableBase = (purchasePrice + purchaseCosts) * (buildingValueRatio / 100) + renovationCost;
  const annualFiscalAmortization = round2(amortizableBase * 0.03);
  const deductibleAmortization = round2(annualFiscalAmortization * rentedRatio);

  const fixedAnnualBills =
    communityAnnual + ibiAnnual + homeInsuranceAnnual + utilitiesAnnual + otherAnnual;
  const deductibleOpex = round2(fixedAnnualBills * rentedRatio + defaultInsuranceAnnual);
  const deductibleInterest = round2(Math.min(year1Interest * rentedRatio, effectiveAnnualRent));

  const netYieldBeforeReduction =
    effectiveAnnualRent - deductibleOpex - deductibleInterest - deductibleAmortization;

  const irpfReductionPct = Math.min(100, Math.max(0, num(input.irpfReductionPct, 50)));
  const irpfMarginalRate = Math.min(50, Math.max(0, num(input.irpfMarginalRate, 30)));

  // Reduction applies only when net yield > 0
  const taxableBaseIrpf = netYieldBeforeReduction > 0
    ? round2(netYieldBeforeReduction * (1 - irpfReductionPct / 100))
    : 0;
  const annualIrpfTax = round2(taxableBaseIrpf * (irpfMarginalRate / 100));

  const cashflowPreTaxAnnual = round2(noiAnnual - annualMortgage);
  const cashflowPostTaxAnnual = round2(cashflowPreTaxAnnual - annualIrpfTax);
  const cashflowPreTaxMonthly = round2(cashflowPreTaxAnnual / 12);
  const cashflowPostTaxMonthly = round2(cashflowPostTaxAnnual / 12);

  const ownCapitalInvested = round2(Math.max(0, totalInvestment - mortgageAmount));

  const grossYieldPct = totalInvestment > 0 ? round2((grossAnnualRent / totalInvestment) * 100) : 0;
  const netYieldPreTaxPct = totalInvestment > 0 ? round2((noiAnnual / totalInvestment) * 100) : 0;
  const netYieldPostTaxPct = totalInvestment > 0 ? round2(((noiAnnual - annualIrpfTax) / totalInvestment) * 100) : 0;
  const roceCashOnCashPct = ownCapitalInvested > 0 ? round2((cashflowPostTaxAnnual / ownCapitalInvested) * 100) : null;
  const paybackYears = noiAnnual > 0 ? round2(totalInvestment / noiAnnual) : 0;

  // Max offer price to hit target pre-tax net yield (keeps expense ratio over price constant)
  const targetNetYieldPct = Math.min(20, Math.max(0.5, num(input.targetNetYieldPct, 6.0)));
  const expenseRatio = purchasePrice > 0 ? purchaseCosts / purchasePrice : 0.1;
  const totalInvCeiling = noiAnnual > 0 ? noiAnnual / (targetNetYieldPct / 100) : 0;
  const maxOfferPrice = round2(Math.max(0, (totalInvCeiling - renovationCost) / (1 + expenseRatio)));
  const offerGap = round2(purchasePrice - maxOfferPrice);

  // Transparent dual IRPF comparison (0% seasonal/unreduced vs 50% habitual LAU)
  const taxableAt0 = netYieldBeforeReduction > 0 ? round2(netYieldBeforeReduction) : 0;
  const irpfAt0 = round2(taxableAt0 * (irpfMarginalRate / 100));
  const cashflowMonthlyAt0 = round2((cashflowPreTaxAnnual - irpfAt0) / 12);
  const netYieldPostAt0 = totalInvestment > 0 ? round2(((noiAnnual - irpfAt0) / totalInvestment) * 100) : 0;

  const taxableAt50 = netYieldBeforeReduction > 0 ? round2(netYieldBeforeReduction * 0.5) : 0;
  const irpfAt50 = round2(taxableAt50 * (irpfMarginalRate / 100));
  const cashflowMonthlyAt50 = round2((cashflowPreTaxAnnual - irpfAt50) / 12);
  const netYieldPostAt50 = totalInvestment > 0 ? round2(((noiAnnual - irpfAt50) / totalInvestment) * 100) : 0;

  const roomsIrpfComparison = {
    irpfAt0,
    cashflowMonthlyAt0,
    netYieldPostAt0,
    irpfAt50,
    cashflowMonthlyAt50,
    netYieldPostAt50,
  };

  let stressTest = null;
  if (!input._skipAux) {
    const plus1 = calculateRentalYield({ ...input, mortgageTin: mortgageTin + 1.0, _skipAux: true });
    const minus1Mo = calculateRentalYield({
      ...input,
      occupancyMonths: Math.max(0, occupancyMonths - 1.0),
      _skipAux: true,
    });
    const combined = calculateRentalYield({
      ...input,
      mortgageTin: mortgageTin + 1.0,
      occupancyMonths: Math.max(0, occupancyMonths - 1.0),
      _skipAux: true,
    });
    stressTest = {
      ratePlus1Pct: plus1.cashflowPostTaxMonthly,
      minus1Month: minus1Mo.cashflowPostTaxMonthly,
      combined: combined.cashflowPostTaxMonthly,
    };
  }

  return {
    mode,
    purchasePrice: round2(purchasePrice),
    purchaseCosts: round2(purchaseCosts),
    renovationCost: round2(renovationCost),
    totalInvestment,
    ownCapitalInvested,
    monthlyRentBase: round2(monthlyRentBase),
    occupancyMonths,
    grossAnnualRent,
    effectiveAnnualRent,
    totalOpexAnnual,
    opexBreakdown: {
      communityAnnual,
      ibiAnnual,
      homeInsuranceAnnual,
      defaultInsuranceAnnual,
      maintenanceAnnual,
      utilitiesAnnual,
      otherAnnual,
    },
    noiAnnual,
    hasMortgage,
    mortgageAmount: round2(mortgageAmount),
    monthlyMortgage,
    annualMortgage,
    year1Interest,
    annualFiscalAmortization,
    deductibleAmortization,
    deductibleOpex,
    netYieldBeforeReduction: round2(netYieldBeforeReduction),
    taxableBaseIrpf,
    annualIrpfTax,
    cashflowPreTaxAnnual,
    cashflowPostTaxAnnual,
    cashflowPreTaxMonthly,
    cashflowPostTaxMonthly,
    grossYieldPct,
    netYieldPreTaxPct,
    netYieldPostTaxPct,
    roceCashOnCashPct,
    paybackYears,
    targetNetYieldPct,
    maxOfferPrice,
    offerGap,
    roomsIrpfComparison,
    stressTest,
  };
}

function simulateMortgageSchedule({ loanAmount, years, type, fixedRate, fixedYears, euribor, spread, extraAnnualPayment, extraMode }) {
  const totalMonths = Math.max(1, Math.round(num(years, 25)) * 12);
  const fixedMonths = type === 'fija' ? totalMonths : type === 'variable' ? 0 : Math.min(totalMonths, Math.max(1, Math.round(num(fixedYears, 5)) * 12));
  const variableRate = Math.max(0, num(euribor, 2.4) + num(spread, 0.65));
  const initialRate = type === 'variable' ? variableRate : Math.max(0, num(fixedRate, 2.8));

  let balance = Math.max(0, num(loanAmount, 0));
  let currentPayment = monthlyAnnuityPayment(balance, initialRate, totalMonths);
  const phase1MonthlyPayment = round2(currentPayment);
  let phase2MonthlyPayment = type === 'mixta' ? null : phase1MonthlyPayment;

  let totalInterest = 0;
  let totalPaid = 0;
  let monthsUsed = 0;
  const annualSchedule = [];

  let yrPayment = 0;
  let yrInterest = 0;
  let yrPrincipal = 0;

  for (let m = 1; m <= totalMonths && balance > 0.005; m++) {
    const isPhase2Start = type === 'mixta' && m === fixedMonths + 1;
    const activeAnnualRate = m <= fixedMonths ? initialRate : variableRate;
    const r = activeAnnualRate / 100 / 12;

    if (isPhase2Start) {
      const contractualRemaining = totalMonths - m + 1;
      let targetMonths = contractualRemaining;
      if (extraMode === 'plazo' && currentPayment > 0) {
        const r1 = initialRate / 100 / 12;
        if (r1 > 0 && currentPayment > balance * r1) {
          const nEff = -Math.log(1 - (balance * r1) / currentPayment) / Math.log(1 + r1);
          if (Number.isFinite(nEff) && nEff > 0) {
            targetMonths = Math.min(contractualRemaining, Math.max(1, nEff));
          }
        } else if (r1 === 0) {
          targetMonths = Math.min(contractualRemaining, Math.max(1, balance / currentPayment));
        }
      }
      if (r <= 0) {
        currentPayment = balance / targetMonths;
      } else {
        const factor = Math.pow(1 + r, targetMonths);
        currentPayment = (balance * (r * factor)) / (factor - 1);
      }
      phase2MonthlyPayment = round2(currentPayment);
    }

    const interest = balance * r;
    let scheduledPrincipal = currentPayment - interest;
    if (scheduledPrincipal < 0) scheduledPrincipal = 0;
    if (scheduledPrincipal > balance) scheduledPrincipal = balance;

    const regularPayment = interest + scheduledPrincipal;
    let extraThisMonth = 0;
    if (extraAnnualPayment > 0 && m % 12 === 0 && balance - scheduledPrincipal > 0.005) {
      extraThisMonth = Math.min(balance - scheduledPrincipal, extraAnnualPayment);
    }

    const totalPrincipalThisMonth = scheduledPrincipal + extraThisMonth;
    balance = Math.max(0, balance - totalPrincipalThisMonth);

    // If extraMode === 'cuota', recalculate regular payment over remaining months
    if (extraThisMonth > 0 && extraMode === 'cuota' && balance > 0.005 && m < totalMonths) {
      const remainingMonths = totalMonths - m;
      currentPayment = monthlyAnnuityPayment(balance, activeAnnualRate, remainingMonths);
    }

    const monthOutflow = regularPayment + extraThisMonth;
    totalInterest += interest;
    totalPaid += monthOutflow;
    monthsUsed = m;

    yrPayment += monthOutflow;
    yrInterest += interest;
    yrPrincipal += totalPrincipalThisMonth;

    if (m % 12 === 0 || balance <= 0.005) {
      annualSchedule.push({
        year: Math.ceil(m / 12),
        annualPayment: round2(yrPayment),
        interestPaid: round2(yrInterest),
        principalPaid: round2(yrPrincipal),
        endingBalance: round2(balance),
      });
      yrPayment = 0;
      yrInterest = 0;
      yrPrincipal = 0;
    }
  }

  return {
    phase1MonthlyPayment,
    phase2MonthlyPayment,
    totalInterest: round2(totalInterest),
    totalPaid: round2(totalPaid),
    monthsUsed,
    annualSchedule,
  };
}

export function calculateMortgage(input = {}) {
  const type = ['fija', 'variable', 'mixta'].includes(input.type) ? input.type : 'fija';
  const propertyPrice = Math.max(0, num(input.propertyPrice, 240000));
  const loanAmount = Math.max(0, num(input.loanAmount, 192000));
  const years = Math.min(40, Math.max(1, Math.round(num(input.years, 25))));
  const fixedRate = Math.max(0, num(input.fixedRate, 2.8));
  const fixedYears = Math.min(years, Math.max(1, Math.round(num(input.fixedYears, 5))));
  const euribor = Math.max(-5, num(input.euribor, 2.4));
  const spread = Math.max(0, num(input.spread, 0.65));
  const extraAnnualPayment = Math.max(0, num(input.extraAnnualPayment, 0));
  const extraMode = input.extraMode === 'cuota' ? 'cuota' : 'plazo';

  const baseline = simulateMortgageSchedule({
    loanAmount,
    years,
    type,
    fixedRate,
    fixedYears,
    euribor,
    spread,
    extraAnnualPayment: 0,
    extraMode,
  });

  const withExtra = extraAnnualPayment > 0
    ? simulateMortgageSchedule({
        loanAmount,
        years,
        type,
        fixedRate,
        fixedYears,
        euribor,
        spread,
        extraAnnualPayment,
        extraMode,
      })
    : baseline;

  const ltvPct = propertyPrice > 0 ? round2((loanAmount / propertyPrice) * 100) : 0;
  const interestSaved = round2(Math.max(0, baseline.totalInterest - withExtra.totalInterest));
  const monthsSaved = Math.max(0, baseline.monthsUsed - withExtra.monthsUsed);

  return {
    type,
    propertyPrice: round2(propertyPrice),
    loanAmount: round2(loanAmount),
    ltvPct,
    years,
    fixedRate,
    fixedYears,
    variableRate: Math.max(0, round2(euribor + spread)),
    extraAnnualPayment: round2(extraAnnualPayment),
    extraMode,
    phase1MonthlyPayment: withExtra.phase1MonthlyPayment,
    phase2MonthlyPayment: withExtra.phase2MonthlyPayment,
    baselineTotalInterest: baseline.totalInterest,
    totalInterest: withExtra.totalInterest,
    totalPaid: withExtra.totalPaid,
    monthsUsed: withExtra.monthsUsed,
    interestSaved,
    monthsSaved,
    annualSchedule: withExtra.annualSchedule,
  };
}

export function calculateMortgageEffort(input = {}) {
  const ccaaKey = CCAA_TAXES[input.ccaa] ? input.ccaa : 'madrid';
  const propertyType = input.propertyType === 'obra-nueva' ? 'obra-nueva' : 'segunda-mano';
  const monthlyNetIncome = Math.max(0, num(input.monthlyNetIncome, 3200));
  const otherMonthlyDebts = Math.max(0, num(input.otherMonthlyDebts, 0));
  const maxEffortPct = Math.min(50, Math.max(15, num(input.maxEffortPct, 35)));
  const availableSavings = Math.max(0, num(input.availableSavings, 65000));
  const maxLtvPct = Math.min(100, Math.max(50, num(input.maxLtvPct, 80)));
  const interestRate = Math.max(0, num(input.interestRate, 2.9));
  const years = Math.min(40, Math.max(5, Math.round(num(input.years, 30))));

  const maxMonthlyQuota = round2(Math.max(0, monthlyNetIncome * (maxEffortPct / 100) - otherMonthlyDebts));
  const maxMortgageByIncome = round2(maxPrincipalFromPayment(maxMonthlyQuota, interestRate, years * 12));

  // If LTV = 80%, mortgage cannot exceed 80% of price -> price <= maxMortgage / 0.80
  const maxPriceByIncome = round2(maxMortgageByIncome / (maxLtvPct / 100));

  // Binary search exact max price affordable by savings (downPayment + CCAA purchase costs <= availableSavings)
  let low = 0;
  let high = 5000000;
  for (let i = 0; i < 45; i++) {
    const mid = (low + high) / 2;
    const costs = calculatePurchaseCosts({
      ccaa: ccaaKey,
      propertyType,
      price: mid,
      hasMortgage: true,
      mortgageLtvPct: maxLtvPct,
    });
    if (costs.cashRequired <= availableSavings) {
      low = mid;
    } else {
      high = mid;
    }
  }
  const maxPriceBySavings = round2(low);

  const recommendedMaxPrice = round2(Math.min(maxPriceByIncome, maxPriceBySavings));
  const recommendedCosts = calculatePurchaseCosts({
    ccaa: ccaaKey,
    propertyType,
    price: recommendedMaxPrice,
    hasMortgage: true,
    mortgageLtvPct: maxLtvPct,
  });

  const recommendedMortgage = recommendedCosts.mortgageAmount;
  const estimatedMonthlyPayment = round2(monthlyAnnuityPayment(recommendedMortgage, interestRate, years * 12));
  const debtRatioPct = monthlyNetIncome > 0
    ? round2(((estimatedMonthlyPayment + otherMonthlyDebts) / monthlyNetIncome) * 100)
    : 0;

  let limitingFactor = 'equilibrado';
  if (Math.abs(maxPriceBySavings - maxPriceByIncome) > 3000) {
    limitingFactor = maxPriceBySavings < maxPriceByIncome ? 'ahorros' : 'ingresos';
  }

  // How much extra savings would be needed to unlock maxPriceByIncome
  const incomeCeilingCosts = calculatePurchaseCosts({
    ccaa: ccaaKey,
    propertyType,
    price: maxPriceByIncome,
    hasMortgage: true,
    mortgageLtvPct: maxLtvPct,
  });
  const extraSavingsForIncomeCeiling = round2(Math.max(0, incomeCeilingCosts.cashRequired - availableSavings));

  return {
    ccaa: ccaaKey,
    ccaaName: CCAA_TAXES[ccaaKey].name,
    propertyType,
    monthlyNetIncome: round2(monthlyNetIncome),
    otherMonthlyDebts: round2(otherMonthlyDebts),
    maxEffortPct,
    availableSavings: round2(availableSavings),
    maxLtvPct,
    interestRate,
    years,
    maxMonthlyQuota,
    maxMortgageByIncome,
    maxPriceByIncome,
    maxPriceBySavings,
    recommendedMaxPrice,
    limitingFactor,
    recommendedMortgage,
    recommendedPurchaseCosts: recommendedCosts.totalPurchaseExpenses,
    recommendedDownPayment: recommendedCosts.downPayment,
    recommendedCashRequired: recommendedCosts.cashRequired,
    estimatedMonthlyPayment,
    debtRatioPct,
    extraSavingsForIncomeCeiling,
  };
}
