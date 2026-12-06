import {
  CANTON_PRESETS,
  computeCantonTransactionFeePct,
  DEFAULT_INPUTS,
  SCENARIO_PRESETS
} from './engine/presets.js';

const URL_PARAM_MAP = {
  p: ['purchasePrice', 'number'],
  dp: ['downpaymentPct', 'number'],
  bvgP: ['bvgShareOfPricePct', 'number'],
  bvgR: ['bvgReturnPct', 'number'],
  rent: ['monthlyRent', 'number'],
  inc: ['grossHouseholdIncome', 'number'],
  n: ['horizonYears', 'number'],
  mr: ['mortgageRatePct', 'number'],
  pa: ['propertyAppreciationPct', 'number'],
  eq: ['equityReturnPct', 'number'],
  bvgM: ['bvgMode', 'string'],
  am: ['amortisationType', 'string'],
  ay: ['amortisationYears', 'number'],
  p3r: ['pillar3aReturnPct', 'number'],
  p3e: ['pillar3aEarners', 'number'],
  can: ['cantonId', 'string'],
  tf: ['transactionFeePct', 'number'],
  sc: ['sellingCostPct', 'number'],
  reg: ['taxRegime', 'string'],
  ftb: ['isFirstTimeBuyer', 'boolean'],
  r3a: ['renterUses3a', 'boolean'],
  s3a: ['staggered3aWithdrawal', 'boolean'],
  itax: ['marginalIncomeTaxPct', 'number'],
  wtax: ['wealthTaxPct', 'number'],
  emw: ['eigenmietwertPct', 'number'],
  stv: ['propertyTaxValueRatio', 'number'],
  mnt: ['maintenancePct', 'number'],
  ri: ['rentInflationPct', 'number'],
  div: ['equityDividendYieldPct', 'number'],
  cpi: ['cpiInflationPct', 'number'],
  real: ['showRealChf', 'boolean'],
  exit: ['includeExitTaxes', 'boolean'],
  cr: ['crashMode', 'string'],
  scen: ['activeScenario', 'string']
};

export function createStore() {
  let state = { ...DEFAULT_INPUTS };
  const listeners = new Set();

  // Hydrate from URL query parameters if present (apply canton/scenario bases first, then exact overrides)
  try {
    const params = new URLSearchParams(window.location.search);
    const urlCanton = params.get('can');
    if (urlCanton && CANTON_PRESETS[urlCanton]) {
      const c = CANTON_PRESETS[urlCanton];
      const urlPrice = Number(params.get('p')) || state.purchasePrice;
      state.cantonId = urlCanton;
      state.transactionFeePct = computeCantonTransactionFeePct(urlCanton, urlPrice);
      state.marginalIncomeTaxPct = c.marginalIncomeTaxPct;
      state.wealthTaxPct = c.wealthTaxPct;
      state.eigenmietwertPct = c.eigenmietwertPct;
      state.propertyTaxValueRatio = c.propertyTaxValueRatio;
    }
    for (const [shortKey, [field, type]] of Object.entries(URL_PARAM_MAP)) {
      if (!params.has(shortKey)) continue;
      const raw = params.get(shortKey);
      if (type === 'number') {
        const val = Number(raw);
        if (Number.isFinite(val)) state[field] = val;
      } else if (type === 'boolean') {
        state[field] = raw === '1' || raw === 'true';
      } else {
        state[field] = raw;
      }
    }
  } catch {
    // Ignore malformed query params
  }

  function notify() {
    for (const fn of listeners) fn(state);
  }

  return {
    getState() {
      return state;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    updateField(key, value) {
      const next = { ...state, [key]: value };
      const scenarioKeys = [
        'mortgageRatePct',
        'propertyAppreciationPct',
        'equityReturnPct',
        'pillar3aReturnPct',
        'rentInflationPct',
        'maintenancePct',
        'cpiInflationPct',
        'crashMode'
      ];
      if (scenarioKeys.includes(key)) {
        next.activeScenario = 'custom';
      }
      const cantonKeys = [
        'transactionFeePct',
        'marginalIncomeTaxPct',
        'wealthTaxPct',
        'eigenmietwertPct',
        'propertyTaxValueRatio'
      ];
      if (cantonKeys.includes(key)) {
        next.cantonId = 'custom';
      }
      if (key === 'purchasePrice' && next.cantonId !== 'custom') {
        next.transactionFeePct = computeCantonTransactionFeePct(next.cantonId, next.purchasePrice);
      }
      state = next;
      notify();
    },
    applyScenario(scenarioId) {
      const preset = SCENARIO_PRESETS[scenarioId];
      if (!preset) return;
      state = {
        ...state,
        ...preset.overrides,
        activeScenario: scenarioId
      };
      notify();
    },
    applyCanton(cantonId) {
      const canton = CANTON_PRESETS[cantonId];
      if (!canton) return;
      state = {
        ...state,
        cantonId,
        transactionFeePct: computeCantonTransactionFeePct(cantonId, state.purchasePrice),
        marginalIncomeTaxPct: canton.marginalIncomeTaxPct,
        wealthTaxPct: canton.wealthTaxPct,
        eigenmietwertPct: canton.eigenmietwertPct,
        propertyTaxValueRatio: canton.propertyTaxValueRatio
      };
      notify();
    },
    reset() {
      state = { ...DEFAULT_INPUTS };
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        // Ignore
      }
      notify();
    },
    buildShareUrl() {
      const params = new URLSearchParams();
      for (const [shortKey, [field, type]] of Object.entries(URL_PARAM_MAP)) {
        const val = state[field];
        if (type === 'boolean') params.set(shortKey, val ? '1' : '0');
        else params.set(shortKey, String(val));
      }
      return `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    }
  };
}
