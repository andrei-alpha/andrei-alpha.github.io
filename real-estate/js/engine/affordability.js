import { estimateCapitalWithdrawalTax } from './taxes.js';

/**
 * Resolves effective equity & mortgage structure given 2nd pillar mode (none, withdrawal, pledge).
 * Enforces the Swiss 10% hard-equity minimum rule when displaying warnings/pass status.
 */
export function resolveCapitalStack(inputs) {
  const price = inputs.purchasePrice;
  const targetDownPct = inputs.downpaymentPct;

  let bvgUsedPct = 0;
  if (inputs.bvgMode !== 'none') {
    // Up to bvgShareOfPricePct, capped so at least 10% hard equity remains if downpayment >= 20%
    const maxBvgAllowedByHardRule = Math.max(0, targetDownPct - 0.10);
    bvgUsedPct = Math.min(inputs.bvgShareOfPricePct, maxBvgAllowedByHardRule, 0.10);
  }

  const hardEquityPct = Math.max(0, targetDownPct - bvgUsedPct);
  const hardEquityChf = price * hardEquityPct;
  const bvgChf = price * bvgUsedPct;
  const transactionFeesChf = price * inputs.transactionFeePct;

  let initialMortgageChf = 0;
  let bvgWithdrawalTax = 0;

  if (inputs.bvgMode === 'none') {
    initialMortgageChf = price * (1 - targetDownPct);
  } else if (inputs.bvgMode === 'withdrawal') {
    // Vorbezug reduces debt directly, triggers upfront Kapitalbezugssteuer
    initialMortgageChf = price * (1 - targetDownPct);
    bvgWithdrawalTax = estimateCapitalWithdrawalTax(bvgChf, inputs.cantonId);
  } else {
    // Verpfändung (pledge): BVG stays in pension fund as collateral; mortgage covers up to (1 - hardEquityPct)
    initialMortgageChf = price - hardEquityChf;
  }

  const tranche1Limit = price * 0.65;
  const mortgageTranche1 = Math.min(initialMortgageChf, tranche1Limit);
  const mortgageTranche2 = Math.max(0, initialMortgageChf - tranche1Limit);

  const upfrontCashRequired = hardEquityChf + transactionFeesChf + bvgWithdrawalTax;
  const hardEquityPass = hardEquityPct >= 0.0999; // allow floating point epsilon
  const totalEquityPass = targetDownPct >= 0.1999;

  return {
    price,
    targetDownPct,
    hardEquityPct,
    bvgUsedPct,
    hardEquityChf,
    bvgChf,
    transactionFeesChf,
    bvgWithdrawalTax,
    initialMortgageChf,
    mortgageTranche1,
    mortgageTranche2,
    upfrontCashRequired,
    hardEquityPass,
    totalEquityPass
  };
}

/**
 * Evaluates Swiss bank Tragbarkeit (Affordability) using the standard 5% imputed rate + 1% maintenance
 * + 2nd mortgage amortisation over amortisationYears, benchmarked against <= 33.33% of gross income.
 */
export function evaluateAffordability(inputs) {
  const stack = resolveCapitalStack(inputs);
  const imputedInterest = stack.initialMortgageChf * 0.05;
  const theoreticalMaintenance = stack.price * 0.01;
  const mandatoryAmortisation = stack.mortgageTranche2 / Math.max(1, inputs.amortisationYears);

  const totalTheoreticalAnnualCost =
    imputedInterest + theoreticalMaintenance + mandatoryAmortisation;

  const grossIncome = Math.max(1, inputs.grossHouseholdIncome);
  const tragbarkeitPct = totalTheoreticalAnnualCost / grossIncome;
  const tragbarkeitPass = tragbarkeitPct <= 1 / 3 + 1e-6;

  // Estimate max affordable purchase price at current downpayment % and BVG mode
  // Linear scaling approximation since Tragbarkeit scales proportionally with purchase price
  const maxCostAllowed = grossIncome / 3;
  const costPerChfPrice = totalTheoreticalAnnualCost / Math.max(1, stack.price);
  const maxAffordablePrice = costPerChfPrice > 0 ? Math.floor(maxCostAllowed / costPerChfPrice / 5000) * 5000 : 0;

  // Actual Year-1 pre-tax financing cash cost at selected mortgage rate
  const actualYear1Interest = stack.initialMortgageChf * inputs.mortgageRatePct;
  const actualYear1Maintenance = stack.price * inputs.maintenancePct;
  const actualYear1CashCost = actualYear1Interest + actualYear1Maintenance + mandatoryAmortisation;

  // Calculate how much extra downpayment (if failing) would make Tragbarkeit pass
  let extraDownpaymentNeeded = 0;
  if (!tragbarkeitPass) {
    // Each CHF of reduced mortgage reduces theoretical cost by 0.05 + (1/amortYears if in 2nd mortgage)
    const deficit = totalTheoreticalAnnualCost - maxCostAllowed;
    const marginalReliefRate = stack.mortgageTranche2 > 0
      ? 0.05 + 1 / Math.max(1, inputs.amortisationYears)
      : 0.05;
    extraDownpaymentNeeded = Math.ceil(deficit / marginalReliefRate / 1000) * 1000;
  }

  const requiredIncomeToPass = Math.ceil((totalTheoreticalAnnualCost * 3) / 1000) * 1000;

  return {
    ...stack,
    imputedInterest,
    theoreticalMaintenance,
    mandatoryAmortisation,
    totalTheoreticalAnnualCost,
    tragbarkeitPct,
    tragbarkeitPass,
    maxAffordablePrice,
    actualYear1Interest,
    actualYear1Maintenance,
    actualYear1CashCost,
    extraDownpaymentNeeded,
    requiredIncomeToPass
  };
}
