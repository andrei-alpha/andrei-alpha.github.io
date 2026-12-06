import { evaluateAffordability } from './affordability.js';
import {
  computeHousingIncomeTaxImpact,
  estimateCapitalWithdrawalTax
} from './taxes.js';

/**
 * Cash-flow-matched comparison of Direct vs. Indirect (Pillar 3a) Amortisation.
 * Both strategies represent the same home purchase and identical annual cash budget:
 * whichever strategy has lower out-of-pocket cash outflow in year t invests the surplus
 * into a liquid taxable ETF at equityReturnPct.
 */
function simulateAmortisationPair(inputs, mortgageRateOverride = null) {
  const effectiveInputs =
    mortgageRateOverride === null ? inputs : { ...inputs, mortgageRatePct: mortgageRateOverride };

  const aff = evaluateAffordability(effectiveInputs);
  const horizon = Math.max(1, Math.round(effectiveInputs.horizonYears));
  const price0 = effectiveInputs.purchasePrice;
  const tranche1Target = price0 * 0.65;
  const annual3aCap = effectiveInputs.pillar3aSingleCap * effectiveInputs.pillar3aEarners;
  const scheduledAnnualAmort = aff.mortgageTranche2 / Math.max(1, effectiveInputs.amortisationYears);

  let propVal = price0;
  let directMortgage = aff.initialMortgageChf;
  let indirectMortgage = aff.initialMortgageChf;

  let indirect3a = 0;
  let directSideEtf = 0;
  let indirectSideEtf = 0;

  let cumDirectTax = 0;
  let cumIndirectTax = 0;

  const directTimeline = [];
  const indirectTimeline = [];

  directTimeline.push({
    year: 0,
    mortgage: directMortgage,
    pillar3a: 0,
    sideEtf: 0,
    netWealth: price0 - directMortgage,
    annualCashOutflow: 0
  });

  indirectTimeline.push({
    year: 0,
    mortgage: indirectMortgage,
    pillar3a: 0,
    sideEtf: 0,
    netWealth: price0 - indirectMortgage,
    annualCashOutflow: 0
  });

  for (let t = 1; t <= horizon; t++) {
    const startProp = propVal;
    const maintenance = startProp * effectiveInputs.maintenancePct;
    const eqRet = effectiveInputs.equityReturnPct;
    const p3aRet = effectiveInputs.pillar3aReturnPct;

    // --- Direct path ---
    const directInterest = directMortgage * effectiveInputs.mortgageRatePct;
    const directAmort =
      t <= effectiveInputs.amortisationYears && directMortgage > tranche1Target + 1
        ? Math.min(scheduledAnnualAmort, directMortgage - tranche1Target)
        : 0;

    const directHousingTax = computeHousingIncomeTaxImpact({
      yearIndex: t,
      propertyValue: startProp,
      mortgageInterest: directInterest,
      maintenanceCost: maintenance,
      inputs: effectiveInputs
    });
    const directWealthTax =
      (Math.max(0, startProp * effectiveInputs.propertyTaxValueRatio - directMortgage) +
        directSideEtf) *
      effectiveInputs.wealthTaxPct;
    const directDivTax =
      directSideEtf * effectiveInputs.equityDividendYieldPct * effectiveInputs.marginalIncomeTaxPct;

    const directOutflow =
      directInterest + maintenance + directAmort + directHousingTax + directWealthTax + directDivTax;

    // --- Indirect path ---
    const indirectInterest = indirectMortgage * effectiveInputs.mortgageRatePct;
    const indirectTotalAmort =
      t <= effectiveInputs.amortisationYears && indirectMortgage > tranche1Target + 1
        ? Math.min(scheduledAnnualAmort, indirectMortgage - tranche1Target)
        : 0;
    const contrib3a = Math.min(indirectTotalAmort, annual3aCap);
    const excessDirectAmort = Math.max(0, indirectTotalAmort - contrib3a);

    const indirectHousingTax = computeHousingIncomeTaxImpact({
      yearIndex: t,
      propertyValue: startProp,
      mortgageInterest: indirectInterest,
      maintenanceCost: maintenance,
      inputs: effectiveInputs
    });
    const p3aTaxSaving = contrib3a * effectiveInputs.marginalIncomeTaxPct;
    const indirectWealthTax =
      (Math.max(0, startProp * effectiveInputs.propertyTaxValueRatio - indirectMortgage) +
        indirectSideEtf) *
      effectiveInputs.wealthTaxPct;
    const indirectDivTax =
      indirectSideEtf * effectiveInputs.equityDividendYieldPct * effectiveInputs.marginalIncomeTaxPct;

    const indirectOutflow =
      indirectInterest +
      maintenance +
      indirectTotalAmort +
      indirectHousingTax -
      p3aTaxSaving +
      indirectWealthTax +
      indirectDivTax;

    cumDirectTax += directHousingTax + directWealthTax + directDivTax;
    cumIndirectTax += indirectHousingTax - p3aTaxSaving + indirectWealthTax + indirectDivTax;

    // Equalize annual cash budget by investing the cash difference in side ETF
    const diff = indirectOutflow - directOutflow;
    directSideEtf =
      directSideEtf * (1 + eqRet) + (diff > 0 ? diff * (1 + eqRet * 0.5) : 0);
    indirectSideEtf =
      indirectSideEtf * (1 + eqRet) + (diff < 0 ? -diff * (1 + eqRet * 0.5) : 0);

    // Update balances
    directMortgage = Math.max(0, directMortgage - directAmort);
    indirectMortgage = Math.max(0, indirectMortgage - excessDirectAmort);
    indirect3a = indirect3a * (1 + p3aRet) + contrib3a * (1 + p3aRet * 0.5);
    propVal = startProp * (1 + effectiveInputs.propertyAppreciationPct);

    const p3aStaggerSplits = effectiveInputs.staggered3aWithdrawal
      ? Math.max(2, effectiveInputs.pillar3aEarners * 2)
      : 1;
    const p3aExitTax = estimateCapitalWithdrawalTax(
      indirect3a,
      effectiveInputs.cantonId,
      p3aStaggerSplits
    );
    const deflator = effectiveInputs.showRealChf
      ? Math.pow(1 + effectiveInputs.cpiInflationPct, t)
      : 1;

    directTimeline.push({
      year: t,
      mortgage: directMortgage / deflator,
      pillar3a: 0,
      sideEtf: directSideEtf / deflator,
      netWealth: (propVal - directMortgage + directSideEtf) / deflator,
      annualCashOutflow: directOutflow / deflator
    });

    indirectTimeline.push({
      year: t,
      mortgage: indirectMortgage / deflator,
      pillar3a: (indirect3a - p3aExitTax) / deflator,
      sideEtf: indirectSideEtf / deflator,
      netWealth: (propVal - indirectMortgage + (indirect3a - p3aExitTax) + indirectSideEtf) / deflator,
      annualCashOutflow: indirectOutflow / deflator
    });
  }

  return {
    aff,
    scheduledAnnualAmort,
    annual3aCap,
    directTimeline,
    indirectTimeline,
    cumDirectTax,
    cumIndirectTax
  };
}

/**
 * Compares Direct vs. Indirect (Pillar 3a) Amortisation using cash-flow parity
 * and solves the exact mortgage interest rate at which Direct catches up to Indirect.
 */
export function compareAmortisationStrategies(inputs) {
  const base = simulateAmortisationPair(inputs);
  const directFinal = base.directTimeline[base.directTimeline.length - 1];
  const indirectFinal = base.indirectTimeline[base.indirectTimeline.length - 1];

  const indirectAdvantageChf = indirectFinal.netWealth - directFinal.netWealth;
  const cumulativeTaxSavingsDelta = base.cumDirectTax - base.cumIndirectTax;
  const overflowAmount = Math.max(0, base.scheduledAnnualAmort - base.annual3aCap);

  // Binary search for break-even mortgage rate in [0%, 15%]
  let low = 0.0;
  let high = 0.15;
  for (let i = 0; i < 28; i++) {
    const mid = (low + high) / 2;
    const probe = simulateAmortisationPair(inputs, mid);
    const dNw = probe.directTimeline[probe.directTimeline.length - 1].netWealth;
    const iNw = probe.indirectTimeline[probe.indirectTimeline.length - 1].netWealth;
    if (iNw > dNw) low = mid;
    else high = mid;
  }
  const breakEvenMortgageRate = (low + high) / 2;

  return {
    directTimeline: base.directTimeline,
    indirectTimeline: base.indirectTimeline,
    directFinalNetWorth: directFinal.netWealth,
    indirectFinalNetWorth: indirectFinal.netWealth,
    indirectAdvantageChf,
    winner: indirectAdvantageChf >= 0 ? 'indirect_3a' : 'direct',
    cumulativeTaxSavingsDelta,
    scheduledAnnualAmort: base.scheduledAnnualAmort,
    annual3aCap: base.annual3aCap,
    overflowAmount,
    breakEvenMortgageRate
  };
}
