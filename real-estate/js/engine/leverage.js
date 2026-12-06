import { runRentVsBuySimulation } from './simulator.js';

/**
 * Computes Leverage & Investment Opportunity analytics:
 * 1. Leverage decay & ROE curve from baseline simulation
 * 2. Stress test curves (Baseline vs. 1990s Housing Crash vs. Equity Crash)
 * 3. Marginal CHF 100,000 capital allocation (Extra Downpayment vs. Global ETF)
 * 4. Optional Lombard-leveraged ETF benchmark (1.3x) to separate leverage from asset class
 */
export function analyzeLeverageAndOpportunity(inputs, baselineSim) {
  const timeline = baselineSim.timeline;
  const horizon = Math.max(1, Math.round(inputs.horizonYears));

  // Stress scenarios on the same buyer parameters
  const propertyCrashSim = runRentVsBuySimulation({
    ...inputs,
    crashMode: 'property_1990s'
  });

  const equityCrashSim = runRentVsBuySimulation({
    ...inputs,
    crashMode: 'equity_crash'
  });

  // Lombard 1.3x Leveraged ETF benchmark (borrowing 30% extra at mortgageRate + 0.6% spread)
  const lombardRate = inputs.mortgageRatePct + 0.006;
  const lombardSeries = timeline.map((point) => {
    if (point.year === 0) return point.rentPortfolioValue;
    // Approximate annual net leveraged return multiplier on renter portfolio
    const unleveragedRate = inputs.equityReturnPct - inputs.equityDividendYieldPct * inputs.marginalIncomeTaxPct;
    const leveragedRate = 1.3 * unleveragedRate - 0.3 * lombardRate;
    const ratio = Math.pow(
      (1 + leveragedRate) / Math.max(0.01, 1 + unleveragedRate),
      point.year
    );
    return point.rentPortfolioValue * ratio;
  });

  // Marginal CHF 100,000 Allocator:
  // Option A: Put CHF 100k extra into downpayment -> guaranteed after-tax mortgage interest saved
  // Option B: Invest CHF 100k into Global Equity ETF -> expected after-dividend-tax growth
  const extraCapital = 100000;
  const isPost2029Only = inputs.taxRegime === 'post_2029';
  const effectiveAfterTaxMortgageYield = isPost2029Only
    ? inputs.mortgageRatePct
    : inputs.mortgageRatePct * (1 - inputs.marginalIncomeTaxPct * 0.7); // blend across transition

  const netEtfReturn =
    inputs.equityReturnPct -
    inputs.equityDividendYieldPct * inputs.marginalIncomeTaxPct -
    inputs.wealthTaxPct;

  const extraDownFinalValue =
    extraCapital * Math.pow(1 + effectiveAfterTaxMortgageYield, horizon);
  const extraEtfFinalValue = extraCapital * Math.pow(1 + netEtfReturn, horizon);

  // Peak LTV warning check in property crash scenario
  let maxCrashLtv = 0;
  let negativeEquityYear = null;
  for (const pt of propertyCrashSim.timeline) {
    if (pt.ltvRatio > maxCrashLtv) maxCrashLtv = pt.ltvRatio;
    if (pt.ltvRatio >= 1.0 && negativeEquityYear === null) {
      negativeEquityYear = pt.year;
    }
  }

  return {
    timeline,
    lombardSeries,
    propertyCrashTimeline: propertyCrashSim.timeline,
    equityCrashTimeline: equityCrashSim.timeline,
    maxCrashLtv,
    negativeEquityYear,
    year1Leverage: timeline[1]?.effectiveLeverage ?? 1 / Math.max(0.05, inputs.downpaymentPct),
    finalLeverage: timeline[timeline.length - 1]?.effectiveLeverage ?? 1,
    year1RoePct: timeline[1]?.annualRoePct ?? 0,
    finalRoePct: timeline[timeline.length - 1]?.annualRoePct ?? 0,
    marginalAllocator: {
      extraCapital,
      effectiveAfterTaxMortgageYield,
      netEtfReturn,
      extraDownFinalValue,
      extraEtfFinalValue,
      etfAdvantageChf: extraEtfFinalValue - extraDownFinalValue
    }
  };
}
