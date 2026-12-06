import { CANTON_PRESETS } from './presets.js';

const BASE_SIMULATION_YEAR = 2026;
const EIGENMIETWERT_ABOLITION_YEAR = 2029;

/**
 * Estimates Swiss progressive capital withdrawal tax (Kapitalbezugssteuer)
 * applied to Pillar 2 (WEF withdrawal) or Pillar 3a payouts.
 * Supports staggered withdrawals across multiple accounts/years to mitigate progression.
 */
export function estimateCapitalWithdrawalTax(amount, cantonId = 'zurich', staggeredAccounts = 1) {
  if (amount <= 0) return 0;
  const canton = CANTON_PRESETS[cantonId] || CANTON_PRESETS.zurich;
  const factor = canton.withdrawalTaxFactor ?? 0.85;
  const splits = Math.max(1, Math.round(staggeredAccounts));
  const trancheAmount = amount / splits;

  // Progressive effective rate bracket model (federal + cantonal/municipal)
  let baseRate = 0.04;
  if (trancheAmount <= 50000) baseRate = 0.032;
  else if (trancheAmount <= 150000) baseRate = 0.048;
  else if (trancheAmount <= 350000) baseRate = 0.064;
  else if (trancheAmount <= 750000) baseRate = 0.082;
  else baseRate = 0.098;

  return Math.round(trancheAmount * baseRate * factor * splits);
}

/**
 * Estimates Swiss property capital gains tax (Grundstückgewinnsteuer) at sale.
 * Models cantonal holding-period discounts (surcharges on short flips, deep discounts >= 15-20y).
 */
export function estimatePropertyGainsTax(grossGain, holdingYears, cantonId = 'zurich') {
  if (grossGain <= 0) return 0;
  const canton = CANTON_PRESETS[cantonId] || CANTON_PRESETS.zurich;
  const baseRate = canton.gainsTaxBaseRate ?? 0.28;

  // Holding-period multiplier: penalizes short holds (< 5y), rewards long holds (10-20y+)
  let durationMultiplier = 1.0;
  if (holdingYears < 2) durationMultiplier = 1.35;
  else if (holdingYears < 5) durationMultiplier = 1.10;
  else if (holdingYears < 10) durationMultiplier = 0.82;
  else if (holdingYears < 15) durationMultiplier = 0.62;
  else if (holdingYears < 20) durationMultiplier = 0.45;
  else durationMultiplier = 0.30;

  return Math.round(grossGain * baseRate * durationMultiplier);
}

/**
 * Determines whether the post-2029 Eigenmietwert abolition applies in simulation year t (1-based).
 */
export function isPostReformYear(yearIndex, taxRegime) {
  if (taxRegime === 'current_law') return false;
  if (taxRegime === 'post_2029') return true;
  const calendarYear = BASE_SIMULATION_YEAR + (yearIndex - 1);
  return calendarYear >= EIGENMIETWERT_ABOLITION_YEAR;
}

/**
 * Calculates the annual income tax delta caused by homeownership (Eigenmietwert minus deductions),
 * separate from Pillar 3a contributions. Positive = extra tax owed; negative = net tax refund.
 */
export function computeHousingIncomeTaxImpact({
  yearIndex,
  propertyValue,
  mortgageInterest,
  maintenanceCost,
  inputs
}) {
  const postReform = isPostReformYear(yearIndex, inputs.taxRegime);

  if (!postReform) {
    // Current law (2026-2028): Eigenmietwert taxed, mortgage interest & maintenance deductible
    const imputedRentalIncome = propertyValue * inputs.eigenmietwertPct;
    const taxableDelta = imputedRentalIncome - mortgageInterest - maintenanceCost;
    return taxableDelta * inputs.marginalIncomeTaxPct;
  }

  // Post-2029 law: Eigenmietwert & maintenance deduction eliminated.
  // First-time home buyers retain a temporary tapering mortgage interest deduction for 10 years.
  if (inputs.isFirstTimeBuyer && yearIndex <= 10) {
    const baseCap = inputs.pillar3aEarners >= 2 ? 10000 : 5000;
    const taperFactor = Math.max(0, 1 - (yearIndex - 1) / 10);
    const allowedInterestDeduction = Math.min(mortgageInterest, baseCap * taperFactor);
    return -allowedInterestDeduction * inputs.marginalIncomeTaxPct;
  }

  return 0;
}
