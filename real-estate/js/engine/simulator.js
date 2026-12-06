import { evaluateAffordability } from './affordability.js';
import {
  computeHousingIncomeTaxImpact,
  estimateCapitalWithdrawalTax,
  estimatePropertyGainsTax
} from './taxes.js';

/**
 * Returns annual property and equity returns for year t (1-based),
 * supporting deterministic crash scenarios alongside steady compounding.
 */
function getAnnualReturns(yearIndex, inputs) {
  const mode = inputs.crashMode || 'none';
  let propReturn = inputs.propertyAppreciationPct;
  let eqReturn = inputs.equityReturnPct;
  let p3aReturn = inputs.pillar3aReturnPct;

  if (mode === 'property_1990s' || mode === 'combined_crash') {
    // Swiss 1990s-style housing correction: -20% cumulative over Years 1-4, then recovery
    if (yearIndex <= 4) propReturn = -0.054;
    else propReturn = Math.max(0.015, inputs.propertyAppreciationPct);
  }

  if (mode === 'equity_crash' || mode === 'combined_crash') {
    // Sharp equity drawdown in Year 1 (-25%), partial bounce Year 2 (+12%), then baseline
    if (yearIndex === 1) {
      eqReturn = -0.25;
      p3aReturn = -0.18;
    } else if (yearIndex === 2) {
      eqReturn = 0.12;
      p3aReturn = 0.09;
    }
  }

  return { propReturn, eqReturn, p3aReturn };
}

/**
 * Simulates Year 0..N wealth & cash-flow paths for Buying vs. Renting + Investing the Difference.
 */
export function runRentVsBuySimulation(inputs) {
  const affordability = evaluateAffordability(inputs);
  const horizon = Math.max(1, Math.round(inputs.horizonYears));
  const price0 = inputs.purchasePrice;
  const tranche1Target = price0 * 0.65;
  const annual3aCap = inputs.pillar3aSingleCap * inputs.pillar3aEarners;

  // Initial state (Year 0)
  let propertyValue = price0;
  let totalMortgage = affordability.initialMortgageChf;
  let pillar3aBalance = 0;       // Buyer Pillar 3a (mortgage-pledged + optional extra 3a)
  let buyerSideEtf = 0;

  // Renter invests exact liquid cash the buyer spent upfront (hard equity + fees + BVG tax)
  let rentPortfolio = affordability.upfrontCashRequired;
  let renter3aBalance = 0;

  // If buyer withdrew BVG (Vorbezug), renter's BVG stays inside pension fund compounding
  let renterExtraBvg = inputs.bvgMode === 'withdrawal' ? affordability.bvgChf : 0;

  const p3aStaggerSplits = inputs.staggered3aWithdrawal
    ? Math.max(2, inputs.pillar3aEarners * 2)
    : 1;

  let annualRent = inputs.monthlyRent * 12;
  let cumulativeBuyUnrecoverable = affordability.transactionFeesChf + affordability.bvgWithdrawalTax;
  let cumulativeRentUnrecoverable = 0;

  const timeline = [];

  // Record Year 0 baseline
  const year0ExitCost = inputs.includeExitTaxes ? price0 * inputs.sellingCostPct : 0;
  timeline.push({
    year: 0,
    propertyValue: price0,
    mortgageTranche1: affordability.mortgageTranche1,
    mortgageTranche2: affordability.mortgageTranche2,
    totalMortgage,
    ltvRatio: totalMortgage / price0,
    pillar3aBalance: 0,
    buyerSideEtf: 0,
    bvgOpportunityDelta: 0,
    buyNetWorth: price0 - totalMortgage - year0ExitCost,
    rentPortfolioValue: rentPortfolio,
    buyMonthlyCashOutflow: 0,
    rentMonthlyCashOutflow: inputs.monthlyRent,
    buyUnrecoverableCost: cumulativeBuyUnrecoverable,
    rentUnrecoverableCost: 0,
    effectiveLeverage: price0 / Math.max(1, price0 - totalMortgage),
    annualRoePct: 0,
    annualInterest: 0,
    annualMaintenance: 0,
    annualAmortisation: 0,
    annualHousingTaxImpact: 0,
    annual3aTaxSaving: 0
  });

  const annualScheduledAmort =
    affordability.mortgageTranche2 / Math.max(1, inputs.amortisationYears);

  for (let t = 1; t <= horizon; t++) {
    const { propReturn, eqReturn, p3aReturn } = getAnnualReturns(t, inputs);
    const startPropValue = propertyValue;
    const startMortgage = totalMortgage;
    const startEquity = Math.max(1, startPropValue - startMortgage);

    // 1. Buyer Operating & Financing Cash Flows
    const mortgageInterest = startMortgage * inputs.mortgageRatePct;
    const maintenanceCost = startPropValue * inputs.maintenancePct;

    // Mandatory 2nd mortgage amortisation (until debt <= 65% of purchase price or period ends)
    let requiredAmortThisYear = 0;
    if (t <= inputs.amortisationYears && startMortgage > tranche1Target + 1) {
      requiredAmortThisYear = Math.min(annualScheduledAmort, startMortgage - tranche1Target);
    }

    let directPrincipalRepay = 0;
    let indirect3aContrib = 0;

    if (inputs.amortisationType === 'direct') {
      directPrincipalRepay = requiredAmortThisYear;
    } else {
      indirect3aContrib = Math.min(requiredAmortThisYear, annual3aCap);
      directPrincipalRepay = Math.max(0, requiredAmortThisYear - indirect3aContrib);
    }

    // Optional symmetric Pillar 3a contributions for both Buyer (remaining cap) & Renter
    const buyerExtra3aContrib = inputs.renterUses3a
      ? Math.max(0, annual3aCap - indirect3aContrib)
      : 0;
    const totalBuyer3aContrib = indirect3aContrib + buyerExtra3aContrib;
    const renter3aContrib = inputs.renterUses3a ? annual3aCap : 0;

    // 2. Swiss Taxes (Eigenmietwert / 2029 abolition + 3a tax shield + wealth + dividend taxes)
    const housingTaxImpact = computeHousingIncomeTaxImpact({
      yearIndex: t,
      propertyValue: startPropValue,
      mortgageInterest,
      maintenanceCost,
      inputs
    });

    const pillar3aTaxSaving = totalBuyer3aContrib * inputs.marginalIncomeTaxPct;
    const taxableNetWorthBuyer =
      Math.max(0, startPropValue * inputs.propertyTaxValueRatio - startMortgage) + buyerSideEtf;
    const buyerWealthTax = taxableNetWorthBuyer * inputs.wealthTaxPct;
    const buyerDividendTax =
      buyerSideEtf * inputs.equityDividendYieldPct * inputs.marginalIncomeTaxPct;

    const totalBuyerCashOutflow =
      mortgageInterest +
      maintenanceCost +
      requiredAmortThisYear +
      buyerExtra3aContrib +
      housingTaxImpact -
      pillar3aTaxSaving +
      buyerWealthTax +
      buyerDividendTax;

    // 3. Renter Cash Flows
    const renter3aTaxSaving = renter3aContrib * inputs.marginalIncomeTaxPct;
    const renterWealthTax = rentPortfolio * inputs.wealthTaxPct;
    const renterDividendTax =
      rentPortfolio * inputs.equityDividendYieldPct * inputs.marginalIncomeTaxPct;
    const totalRenterCashOutflow =
      annualRent + renter3aContrib - renter3aTaxSaving + renterWealthTax + renterDividendTax;

    // 4. Reinvest Monthly/Annual Cash-Flow Difference
    const cashDiff = totalBuyerCashOutflow - totalRenterCashOutflow;

    // Apply investment growth (mid-year convention for periodic contributions)
    rentPortfolio =
      rentPortfolio * (1 + eqReturn) + (cashDiff > 0 ? cashDiff * (1 + eqReturn * 0.5) : 0);
    buyerSideEtf =
      buyerSideEtf * (1 + eqReturn) + (cashDiff < 0 ? -cashDiff * (1 + eqReturn * 0.5) : 0);
    pillar3aBalance =
      pillar3aBalance * (1 + p3aReturn) + totalBuyer3aContrib * (1 + p3aReturn * 0.5);
    renter3aBalance =
      renter3aBalance * (1 + p3aReturn) + renter3aContrib * (1 + p3aReturn * 0.5);

    // Update Mortgage & Property Value
    totalMortgage = Math.max(0, startMortgage - directPrincipalRepay);
    propertyValue = startPropValue * (1 + propReturn);

    // Renter's preserved BVG grows tax-free at bvgReturnPct
    if (renterExtraBvg > 0) {
      renterExtraBvg = renterExtraBvg * (1 + inputs.bvgReturnPct);
    }
    const bvgOpportunityDelta =
      renterExtraBvg > 0
        ? renterExtraBvg - estimateCapitalWithdrawalTax(renterExtraBvg, inputs.cantonId, 1)
        : 0;

    // 5. Unrecoverable Costs Tracking (excluding forced savings / amortisation & 3a savings)
    const yearBuyUnrecoverable =
      mortgageInterest +
      maintenanceCost +
      housingTaxImpact -
      pillar3aTaxSaving +
      buyerWealthTax +
      buyerDividendTax;
    const yearRentUnrecoverable =
      annualRent - renter3aTaxSaving + renterWealthTax + renterDividendTax;

    cumulativeBuyUnrecoverable += yearBuyUnrecoverable;
    cumulativeRentUnrecoverable += yearRentUnrecoverable;

    // 6. Net Worth Valuation at End of Year t
    const exitSellingCost = inputs.includeExitTaxes ? propertyValue * inputs.sellingCostPct : 0;
    const grossGain = Math.max(0, propertyValue - price0 - exitSellingCost);
    const propertyGainsTax = inputs.includeExitTaxes
      ? estimatePropertyGainsTax(grossGain, t, inputs.cantonId)
      : 0;
    const pillar3aExitTax = estimateCapitalWithdrawalTax(
      pillar3aBalance,
      inputs.cantonId,
      p3aStaggerSplits
    );
    const renter3aExitTax = estimateCapitalWithdrawalTax(
      renter3aBalance,
      inputs.cantonId,
      p3aStaggerSplits
    );

    const nominalBuyNetWorth =
      propertyValue -
      totalMortgage -
      exitSellingCost -
      propertyGainsTax +
      (pillar3aBalance - pillar3aExitTax) +
      buyerSideEtf -
      bvgOpportunityDelta;

    const nominalRentNetWorth = rentPortfolio + (renter3aBalance - renter3aExitTax);

    // Real vs Nominal deflator
    const deflator = inputs.showRealChf ? Math.pow(1 + inputs.cpiInflationPct, t) : 1;

    // ROE on home equity (pre-exit-tax operating + appreciation return on start-of-year equity)
    const appreciationGain = propertyValue - startPropValue;
    const imputedSavedRent = annualRent;
    const operatingNetCost =
      mortgageInterest + maintenanceCost + housingTaxImpact + buyerWealthTax - pillar3aTaxSaving;
    const annualRoePct = (appreciationGain + imputedSavedRent - operatingNetCost) / startEquity;

    timeline.push({
      year: t,
      propertyValue: propertyValue / deflator,
      mortgageTranche1: Math.min(totalMortgage, tranche1Target) / deflator,
      mortgageTranche2: Math.max(0, totalMortgage - tranche1Target) / deflator,
      totalMortgage: totalMortgage / deflator,
      ltvRatio: totalMortgage / Math.max(1, propertyValue),
      pillar3aBalance: (pillar3aBalance - pillar3aExitTax) / deflator,
      buyerSideEtf: buyerSideEtf / deflator,
      bvgOpportunityDelta: bvgOpportunityDelta / deflator,
      buyNetWorth: nominalBuyNetWorth / deflator,
      rentPortfolioValue: nominalRentNetWorth / deflator,
      buyMonthlyCashOutflow: totalBuyerCashOutflow / 12 / deflator,
      rentMonthlyCashOutflow: totalRenterCashOutflow / 12 / deflator,
      buyUnrecoverableCost: yearBuyUnrecoverable / deflator,
      rentUnrecoverableCost: yearRentUnrecoverable / deflator,
      cumulativeBuyUnrecoverable: cumulativeBuyUnrecoverable / deflator,
      cumulativeRentUnrecoverable: cumulativeRentUnrecoverable / deflator,
      effectiveLeverage: startPropValue / startEquity,
      annualRoePct,
      annualInterest: mortgageInterest / deflator,
      annualMaintenance: maintenanceCost / deflator,
      annualAmortisation: requiredAmortThisYear / deflator,
      annualBuyer3aTotal: totalBuyer3aContrib / deflator,
      annualRenter3aTotal: renter3aContrib / deflator,
      annualHousingTaxImpact: housingTaxImpact / deflator,
      annual3aTaxSaving: pillar3aTaxSaving / deflator,
      annualRenter3aTaxSaving: renter3aTaxSaving / deflator
    });

    // Inflate rent for next year
    annualRent = annualRent * (1 + inputs.rentInflationPct);
  }

  const finalPoint = timeline[timeline.length - 1];
  const year1Point = timeline[1];

  const netWorthDeltaChf = finalPoint.buyNetWorth - finalPoint.rentPortfolioValue;
  const baseDenom = Math.max(1, Math.abs(finalPoint.rentPortfolioValue));
  const netWorthDeltaPct = netWorthDeltaChf / baseDenom;

  let winner = 'tie';
  if (netWorthDeltaChf > 500) winner = 'buy';
  else if (netWorthDeltaChf < -500) winner = 'rent';

  // Break-even horizon: last permanent crossover into positive Buy advantage
  let breakEvenYear = null;
  if (finalPoint.buyNetWorth >= finalPoint.rentPortfolioValue) {
    // Walk backwards to find when Buy permanently crossed above Rent
    let crossIdx = timeline.length - 1;
    while (crossIdx > 1 && timeline[crossIdx - 1].buyNetWorth >= timeline[crossIdx - 1].rentPortfolioValue) {
      crossIdx--;
    }
    if (crossIdx <= 1 && timeline[1].buyNetWorth >= timeline[1].rentPortfolioValue) {
      breakEvenYear = 1;
    } else {
      const prev = timeline[crossIdx - 1];
      const curr = timeline[crossIdx];
      const d0 = prev.buyNetWorth - prev.rentPortfolioValue;
      const d1 = curr.buyNetWorth - curr.rentPortfolioValue;
      const frac = d1 !== d0 ? Math.max(0, Math.min(1, -d0 / (d1 - d0))) : 0;
      breakEvenYear = Number((prev.year + frac).toFixed(1));
    }
  }

  return {
    kpis: {
      winner,
      netWorthDeltaChf,
      netWorthDeltaPct,
      year1MonthlyCashDiffChf: year1Point.buyMonthlyCashOutflow - year1Point.rentMonthlyCashOutflow,
      year1BuyMonthlyOutflow: year1Point.buyMonthlyCashOutflow,
      year1RentMonthlyOutflow: year1Point.rentMonthlyCashOutflow,
      year1ForcedSavingsMonthly: year1Point.annualAmortisation / 12,
      tragbarkeitPct: affordability.tragbarkeitPct,
      tragbarkeitPass: affordability.tragbarkeitPass,
      maxAffordablePrice: affordability.maxAffordablePrice,
      breakEvenYear,
      impliedGrossRentalYield: (inputs.monthlyRent * 12) / Math.max(1, inputs.purchasePrice)
    },
    affordability,
    timeline
  };
}

/**
 * Solves the monthly rent at which Buying and Renting yield equal net worth at Year N.
 */
export function solveBreakEvenMonthlyRent(inputs) {
  let low = 200;
  let high = 25000;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    const probe = runRentVsBuySimulation({ ...inputs, monthlyRent: mid });
    // Higher rent favors Buying (positive delta), lower rent favors Renting (negative delta)
    if (probe.kpis.netWorthDeltaChf > 0) high = mid;
    else low = mid;
  }
  return Math.round((low + high) / 2);
}

/**
 * Generates a 5x5 sensitivity grid crossing Property Appreciation vs. Equity Return.
 */
export function computeSensitivityMatrix(inputs) {
  const propRates = [0.005, 0.015, 0.022, 0.030, 0.040];
  const equityRates = [0.035, 0.050, 0.065, 0.080, 0.095];

  const rows = propRates.map((propRate) => {
    const cells = equityRates.map((eqRate) => {
      const sim = runRentVsBuySimulation({
        ...inputs,
        propertyAppreciationPct: propRate,
        equityReturnPct: eqRate
      });
      return {
        propRate,
        eqRate,
        deltaChf: sim.kpis.netWorthDeltaChf,
        winner: sim.kpis.winner,
        breakEvenYear: sim.kpis.breakEvenYear
      };
    });
    return { propRate, cells };
  });

  return { propRates, equityRates, rows };
}
