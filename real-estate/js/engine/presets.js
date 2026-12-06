/**
 * Representative Swiss Cantonal Presets & Macro Scenario Presets
 * Values represent typical homeowner profiles and transaction/tax characteristics.
 */

export const CANTON_PRESETS = {
  zurich: {
    id: 'zurich',
    name: 'Zurich (ZH)',
    transactionFeePct: 0.0025,     // ~0.1% notary + registry split
    marginalIncomeTaxPct: 0.26,    // Typical middle-upper income marginal combined rate
    wealthTaxPct: 0.0035,
    eigenmietwertPct: 0.035,       // ~3.5% of market value
    propertyTaxValueRatio: 0.70,
    withdrawalTaxFactor: 0.85,     // Relative Kapitalbezugssteuer multiplier
    gainsTaxBaseRate: 0.28,        // Grundstückgewinnsteuer base factor
    notes: 'No cantonal transfer tax (Handänderungssteuer abolished); moderate income & wealth tax.'
  },
  aargau: {
    id: 'aargau',
    name: 'Aargau (AG)',
    transactionFeePct: 0.0040,     // ~0.4% notary + land registry fees
    marginalIncomeTaxPct: 0.25,
    wealthTaxPct: 0.0032,
    eigenmietwertPct: 0.034,
    propertyTaxValueRatio: 0.70,
    withdrawalTaxFactor: 0.75,
    gainsTaxBaseRate: 0.26,
    notes: 'Low transaction costs (no transfer tax) and competitive income/withdrawal tax.'
  },
  vaud: {
    id: 'vaud',
    name: 'Vaud (VD)',
    transactionFeePct: 0.0330,     // ~2.2% transfer tax + ~1.1% notary/registry
    marginalIncomeTaxPct: 0.33,
    wealthTaxPct: 0.0055,
    eigenmietwertPct: 0.035,
    propertyTaxValueRatio: 0.75,
    withdrawalTaxFactor: 1.05,
    gainsTaxBaseRate: 0.30,
    notes: 'High upfront buyer transaction fees (~3.3% droits de mutation + notary) and higher marginal tax.'
  },
  geneva: {
    id: 'geneva',
    name: 'Geneva (GE)',
    transactionFeePct: 0.0166,     // Dynamic: 3.0% registration minus 2026 Casatax CHF 20,924 if <= CHF 1,394,928 + ~0.4% notary
    marginalIncomeTaxPct: 0.35,
    wealthTaxPct: 0.0060,
    eigenmietwertPct: 0.036,
    propertyTaxValueRatio: 0.75,
    withdrawalTaxFactor: 1.10,
    gainsTaxBaseRate: 0.30,
    notes: '3% transfer tax + ~0.4% notary, with 2026 Casatax relief (-CHF 20,924) for primary homes <= CHF 1,394,928.'
  },
  zug: {
    id: 'zug',
    name: 'Zug (ZG)',
    transactionFeePct: 0.0020,     // Minimal registry/notary fees
    marginalIncomeTaxPct: 0.18,
    wealthTaxPct: 0.0018,
    eigenmietwertPct: 0.033,
    propertyTaxValueRatio: 0.70,
    withdrawalTaxFactor: 0.55,
    gainsTaxBaseRate: 0.22,
    notes: 'Lowest income, wealth, and capital withdrawal taxes; minimal transaction friction.'
  },
  bern: {
    id: 'bern',
    name: 'Bern (BE)',
    transactionFeePct: 0.0100,     // Dynamic: 0% transfer tax on first 800k + 1.8% above + 0.4% notary
    marginalIncomeTaxPct: 0.34,
    wealthTaxPct: 0.0052,
    eigenmietwertPct: 0.035,
    propertyTaxValueRatio: 0.72,
    withdrawalTaxFactor: 1.00,
    gainsTaxBaseRate: 0.29,
    notes: '1.8% transfer tax above CHF 800k exemption (primary residence) + ~0.4% notary; higher income & wealth tax.'
  },
  luzern: {
    id: 'luzern',
    name: 'Luzern (LU)',
    transactionFeePct: 0.0190,     // 1.5% Handänderungssteuer + ~0.4% notary/registry
    marginalIncomeTaxPct: 0.24,
    wealthTaxPct: 0.0038,
    eigenmietwertPct: 0.034,
    propertyTaxValueRatio: 0.72,
    withdrawalTaxFactor: 0.80,
    gainsTaxBaseRate: 0.27,
    notes: '1.5% transfer tax + ~0.4% notary fees; competitive income tax.'
  },
  graubuenden: {
    id: 'graubuenden',
    name: 'Graubünden (GR)',
    transactionFeePct: 0.0210,     // Municipal transfer tax (up to ~2%) + notary/registry
    marginalIncomeTaxPct: 0.25,
    wealthTaxPct: 0.0034,
    eigenmietwertPct: 0.035,
    propertyTaxValueRatio: 0.72,
    withdrawalTaxFactor: 0.80,
    gainsTaxBaseRate: 0.26,
    notes: 'Municipal transfer tax (up to ~2%) + notary fees; moderate income & wealth tax.'
  },
  custom: {
    id: 'custom',
    name: 'Custom Canton',
    transactionFeePct: 0.0100,
    marginalIncomeTaxPct: 0.26,
    wealthTaxPct: 0.0035,
    eigenmietwertPct: 0.035,
    propertyTaxValueRatio: 0.70,
    withdrawalTaxFactor: 0.85,
    gainsTaxBaseRate: 0.28,
    notes: 'User-customized cantonal fee and tax assumptions.'
  }
};

export const SCENARIO_PRESETS = {
  historical: {
    id: 'historical',
    label: 'Historical Swiss Avg',
    description: 'Long-term Swiss average: ~1.75% mortgage, 2.2% property growth, 6.8% global equities.',
    overrides: {
      mortgageRatePct: 0.0175,
      propertyAppreciationPct: 0.022,
      equityReturnPct: 0.068,
      pillar3aReturnPct: 0.055,
      rentInflationPct: 0.015,
      maintenancePct: 0.010,
      cpiInflationPct: 0.012,
      crashMode: 'none'
    }
  },
  conservative: {
    id: 'conservative',
    label: 'Conservative',
    description: 'Cautious outlook: 2.5% mortgage rate, sluggish 1.2% property growth, 5.0% equities.',
    overrides: {
      mortgageRatePct: 0.025,
      propertyAppreciationPct: 0.012,
      equityReturnPct: 0.050,
      pillar3aReturnPct: 0.042,
      rentInflationPct: 0.012,
      maintenancePct: 0.012,
      cpiInflationPct: 0.015,
      crashMode: 'none'
    }
  },
  high_rates: {
    id: 'high_rates',
    label: 'High Rates',
    description: 'Inflationary stress: 4.25% mortgage rates, flat 0.5% property growth, 2.5% rent inflation.',
    overrides: {
      mortgageRatePct: 0.0425,
      propertyAppreciationPct: 0.005,
      equityReturnPct: 0.060,
      pillar3aReturnPct: 0.048,
      rentInflationPct: 0.025,
      maintenancePct: 0.011,
      cpiInflationPct: 0.025,
      crashMode: 'none'
    }
  },
  market_crash: {
    id: 'market_crash',
    label: 'Market Crash',
    description: '1990s-style housing downturn (-20% property over 4 yrs) + Year-1 equity drop (-25%).',
    overrides: {
      mortgageRatePct: 0.030,
      propertyAppreciationPct: 0.015,
      equityReturnPct: 0.062,
      pillar3aReturnPct: 0.050,
      rentInflationPct: 0.008,
      maintenancePct: 0.012,
      cpiInflationPct: 0.010,
      crashMode: 'combined_crash'
    }
  }
};

export const DEFAULT_INPUTS = {
  // Meta / Presets
  activeScenario: 'historical',
  cantonId: 'zurich',

  // Basic Inputs
  purchasePrice: 1200000,
  downpaymentPct: 0.20,
  bvgShareOfPricePct: 0.05,       // 5% from 2nd pillar, 15% hard equity
  monthlyRent: 3100,
  grossHouseholdIncome: 225000,
  horizonYears: 20,
  mortgageRatePct: 0.0175,
  propertyAppreciationPct: 0.022,
  equityReturnPct: 0.068,

  // Advanced: Financing & Pension
  bvgMode: 'none',                // 'none' | 'withdrawal' | 'pledge'
  bvgReturnPct: 0.015,
  amortisationType: 'indirect_3a',// 'indirect_3a' | 'direct'
  pillar3aReturnPct: 0.055,
  pillar3aEarners: 2,             // 1 or 2 employed earners (7,258 vs 14,516 CHF)
  pillar3aSingleCap: 7258,        // 2026 statutory Swiss max with 2nd pillar
  amortisationYears: 15,
  transactionFeePct: CANTON_PRESETS.zurich.transactionFeePct,
  sellingCostPct: 0.025,

  // Advanced: Taxes & Operating
  taxRegime: 'transition_2029',   // 'transition_2029' | 'current_law' | 'post_2029'
  isFirstTimeBuyer: true,
  renterUses3a: true,             // Symmetric Pillar 3a access for renter & buyer
  staggered3aWithdrawal: true,    // Stagger 3a payouts across accounts/spouses to reduce progressive tax
  marginalIncomeTaxPct: CANTON_PRESETS.zurich.marginalIncomeTaxPct,
  wealthTaxPct: CANTON_PRESETS.zurich.wealthTaxPct,
  eigenmietwertPct: CANTON_PRESETS.zurich.eigenmietwertPct,
  propertyTaxValueRatio: CANTON_PRESETS.zurich.propertyTaxValueRatio,
  maintenancePct: 0.010,
  rentInflationPct: 0.015,
  equityDividendYieldPct: 0.020,
  cpiInflationPct: 0.012,
  includeExitTaxes: true,
  showRealChf: false,
  crashMode: 'none'               // 'none' | 'property_1990s' | 'equity_crash' | 'combined_crash'
};

/**
 * Computes effective upfront buyer transaction/notary fee % for a canton and purchase price,
 * incorporating statutory primary-residence exemptions in Bern and Geneva (2026 Casatax).
 */
export function computeCantonTransactionFeePct(cantonId, purchasePrice) {
  const price = Math.max(1, purchasePrice);
  if (cantonId === 'bern') {
    const taxableBase = Math.max(0, price - 800000);
    const totalFee = taxableBase * 0.018 + price * 0.004;
    return Number((totalFee / price).toFixed(4));
  }
  if (cantonId === 'geneva') {
    const baseDuty = price * 0.03;
    const casataxDiscount = price <= 1394928 ? 20924 : 0;
    const totalFee = Math.max(0, baseDuty - casataxDiscount) + price * 0.004;
    return Number((totalFee / price).toFixed(4));
  }
  const canton = CANTON_PRESETS[cantonId] || CANTON_PRESETS.zurich;
  return canton.transactionFeePct;
}
