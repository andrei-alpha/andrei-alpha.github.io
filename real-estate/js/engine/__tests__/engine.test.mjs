import { DEFAULT_INPUTS, CANTON_PRESETS } from '../presets.js';
import { evaluateAffordability } from '../affordability.js';
import { runRentVsBuySimulation, computeSensitivityMatrix } from '../simulator.js';
import { compareAmortisationStrategies } from '../amortisation.js';
import { analyzeLeverageAndOpportunity } from '../leverage.js';

function assert(cond, msg) {
  if (!cond) {
    throw new Error('ASSERTION FAILED: ' + msg);
  }
}

function approx(a, b, tol, msg) {
  if (Math.abs(a - b) > tol) {
    throw new Error(`ASSERTION FAILED (${msg}): expected ${a} ≈ ${b} (tol ${tol})`);
  }
}

// 1. Tragbarkeit test: 1.2M price, 20% down -> 960k mortgage, 180k tranche2
// 960k * 5% = 48,000; 1.2M * 1% = 12,000; 180k / 15 = 12,000 => 72,000 / yr
// At 190,000 income: 72,000 / 190,000 = 37.89% -> FAIL
// At 216,000 income: 72,000 / 216,000 = 33.33% -> PASS
const affFail = evaluateAffordability({ ...DEFAULT_INPUTS, grossHouseholdIncome: 190000 });
approx(affFail.totalTheoreticalAnnualCost, 72000, 1, 'Tragbarkeit cost 72k');
assert(affFail.tragbarkeitPass === false, 'Should FAIL Tragbarkeit at 190k income');

const affPass = evaluateAffordability({ ...DEFAULT_INPUTS, grossHouseholdIncome: 216000 });
assert(affPass.tragbarkeitPass === true, 'Should PASS Tragbarkeit at 216k income');

// 2. Hard equity & 20% minimum rules
const hardPass = evaluateAffordability({ ...DEFAULT_INPUTS, downpaymentPct: 0.20, bvgMode: 'withdrawal', bvgShareOfPricePct: 0.10 });
assert(hardPass.hardEquityPass === true && hardPass.totalEquityPass === true, '20% down with 10% BVG passes both rules');
const totalFail = evaluateAffordability({ ...DEFAULT_INPUTS, downpaymentPct: 0.15, bvgMode: 'withdrawal', bvgShareOfPricePct: 0.10 });
assert(totalFail.totalEquityPass === false, '15% down fails 20% minimum downpayment rule');
const hardFail = evaluateAffordability({ ...DEFAULT_INPUTS, downpaymentPct: 0.08, bvgMode: 'none' });
assert(hardFail.hardEquityPass === false, '8% down fails 10% hard equity rule');

// 3. BVG Pledge vs Withdrawal debt difference
const pledge = evaluateAffordability({ ...DEFAULT_INPUTS, downpaymentPct: 0.20, bvgMode: 'pledge', bvgShareOfPricePct: 0.10 });
approx(pledge.initialMortgageChf, 1200000 * 0.90, 1, 'Pledge keeps 90% LTV mortgage');
assert(pledge.bvgWithdrawalTax === 0, 'Pledge triggers zero withdrawal tax');

// 4. Simulation timeline length and Year 0 parity
const sim = runRentVsBuySimulation(DEFAULT_INPUTS);
assert(sim.timeline.length === DEFAULT_INPUTS.horizonYears + 1, 'Timeline length matches horizon + 1');
assert(sim.timeline[0].rentPortfolioValue === sim.affordability.upfrontCashRequired, 'Renter starts with exact buyer upfront cash');

// 5. All 8 Cantonal Presets valid
for (const key of ['zurich', 'aargau', 'bern', 'luzern', 'graubuenden', 'vaud', 'geneva', 'zug']) {
  assert(Boolean(CANTON_PRESETS[key]), `Canton preset ${key} exists`);
  const s = runRentVsBuySimulation({ ...DEFAULT_INPUTS, cantonId: key, transactionFeePct: CANTON_PRESETS[key].transactionFeePct });
  assert(Number.isFinite(s.kpis.netWorthDeltaChf), `Canton ${key} simulation finite`);
}

// 6. Amortisation comparison & break-even rate
const amort = compareAmortisationStrategies(DEFAULT_INPUTS);
assert(amort.indirectAdvantageChf > 0, 'Indirect amortisation beats Direct at 1.75% mortgage rate');
assert(amort.breakEvenMortgageRate > 0.02 && amort.breakEvenMortgageRate < 0.10, 'Break-even rate in plausible range');

// 7. Sensitivity matrix & Leverage analysis
const matrix = computeSensitivityMatrix(DEFAULT_INPUTS);
assert(matrix.rows.length === 5 && matrix.rows[0].cells.length === 5, '5x5 sensitivity matrix');

const lev = analyzeLeverageAndOpportunity(DEFAULT_INPUTS, sim);
approx(lev.year1Leverage, 5.0, 0.05, 'Year 1 leverage is ~5x at 20% down');
assert(lev.finalLeverage < lev.year1Leverage, 'Leverage decays over time');
assert(lev.maxCrashLtv > 0.85, 'Property crash pushes LTV above 85%');

print('ALL_ENGINE_TESTS_PASSED');
