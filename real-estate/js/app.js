import { CANTON_PRESETS, SCENARIO_PRESETS } from './engine/presets.js';
import { evaluateAffordability } from './engine/affordability.js';
import { computeSensitivityMatrix, runRentVsBuySimulation } from './engine/simulator.js';
import { compareAmortisationStrategies } from './engine/amortisation.js';
import { analyzeLeverageAndOpportunity } from './engine/leverage.js';
import { createStore } from './state.js';
import { attachChartResizeObserver, drawBarChart, drawLineChart, formatChf } from './charts.js';

const store = createStore();
let activeTab = 'compare';
let showLombardBenchmark = false;
let saronSharePct = 50;
let rateShockPct = 3.5;

const pct = (v, digits = 2) => `${(v * 100).toFixed(digits)}%`;

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove('visible'), 2400);
}

/**
 * Renders Basic & Advanced Global Inputs inside the Left Sidebar / Mobile Drawer.
 */
function buildSidebarInputs() {
  const container = document.getElementById('sidebar-inputs-container');
  container.innerHTML = `
    <section>
      <h2 class="input-section-title">Basic Parameters</h2>
      <div class="input-group">
        ${sliderField({
          id: 'purchasePrice',
          label: 'Property Purchase Price',
          tip: 'Agreed purchase price in CHF (excluding notary/transfer fees).',
          min: 400000, max: 3500000, step: 25000, unit: 'CHF', scale: 1
        })}
        ${sliderField({
          id: 'downpaymentPct',
          label: 'Total Downpayment',
          tip: 'Swiss banks require at least 20% downpayment, of which >=10% must be hard equity (non-BVG).',
          min: 10, max: 60, step: 1, unit: '%', scale: 100, short: true
        })}
        ${sliderField({
          id: 'monthlyRent',
          label: 'Current Monthly Rent',
          tip: 'Comparable monthly rent you pay (or would pay) instead of buying.',
          min: 1200, max: 8000, step: 50, unit: 'CHF', scale: 1
        })}
        ${sliderField({
          id: 'grossHouseholdIncome',
          label: 'Gross Household Income',
          tip: 'Combined annual gross salary used by Swiss banks for Tragbarkeit (<=33.3% rule).',
          min: 80000, max: 600000, step: 5000, unit: 'CHF/yr', scale: 1
        })}
        ${sliderField({
          id: 'horizonYears',
          label: 'Time Horizon (N)',
          tip: 'Holding period in years for net worth comparison.',
          min: 5, max: 40, step: 1, unit: 'yrs', scale: 1, short: true
        })}
        ${sliderField({
          id: 'mortgageRatePct',
          label: 'Mortgage Interest Rate',
          tip: 'Blended effective interest rate (SARON + margin or fixed tranche).',
          min: 0.5, max: 5.5, step: 0.05, unit: '%', scale: 100, short: true
        })}
        ${sliderField({
          id: 'propertyAppreciationPct',
          label: 'Property Appreciation / yr',
          tip: 'Expected nominal annual property value growth.',
          min: -2.0, max: 6.0, step: 0.1, unit: '%', scale: 100, short: true
        })}
        ${sliderField({
          id: 'equityReturnPct',
          label: 'Stock Market Return / yr',
          tip: 'Expected nominal total return of global equity ETFs (dividends + price growth).',
          min: 0.0, max: 11.0, step: 0.1, unit: '%', scale: 100, short: true
        })}
      </div>
    </section>

    <details class="adv-accordion" open>
      <summary>Financing, 2nd Pillar &amp; Amortisation</summary>
      <div class="accordion-body">
        <div class="slider-field">
          <div class="slider-label-row">
            <div class="label-with-tip">
              <label>2nd Pillar (BVG) Usage</label>
              <button type="button" class="info-tip" data-tip-title="2nd Pillar (BVG) Usage" data-tip="Withdrawal (Vorbezug) lowers debt but triggers capital tax &amp; reduces pension; Pledge (Verpfändung) keeps pension invested as collateral." aria-label="Explain 2nd Pillar Usage">?</button>
            </div>
          </div>
          <div class="segmented-control" data-seg="bvgMode">
            <button type="button" class="seg-btn" data-val="none">No BVG</button>
            <button type="button" class="seg-btn" data-val="withdrawal">Withdraw</button>
            <button type="button" class="seg-btn" data-val="pledge">Pledge</button>
          </div>
        </div>

        <div id="bvg-share-wrapper">
          ${sliderField({
            id: 'bvgShareOfPricePct',
            label: '2nd Pillar Share of Price',
            tip: 'Max 10% of purchase price can come from 2nd pillar (subject to >=10% hard equity).',
            min: 0, max: 10, step: 0.5, unit: '%', scale: 100, short: true
          })}
          ${sliderField({
            id: 'bvgReturnPct',
            label: '2nd Pillar Return / yr',
            tip: 'Expected annual BVG pension fund interest rate.',
            min: 1.0, max: 3.5, step: 0.25, unit: '%', scale: 100, short: true
          })}
        </div>

        <div class="slider-field">
          <div class="slider-label-row">
            <div class="label-with-tip">
              <label>Amortisation Method</label>
              <button type="button" class="info-tip" data-tip-title="Direct vs. Indirect Amortisation" data-tip="Direct reduces mortgage principal each year; Indirect pays into a tax-deductible Pillar 3a investment account pledged to the bank." aria-label="Explain Amortisation Method">?</button>
            </div>
          </div>
          <div class="segmented-control" data-seg="amortisationType">
            <button type="button" class="seg-btn" data-val="indirect_3a">Indirect (3a)</button>
            <button type="button" class="seg-btn" data-val="direct">Direct</button>
          </div>
        </div>

        ${sliderField({
          id: 'pillar3aReturnPct',
          label: 'Pillar 3a Equity Return / yr',
          tip: 'Expected return inside a low-fee 3a equity fund (e.g. VIAC/finpension).',
          min: 1.0, max: 8.5, step: 0.1, unit: '%', scale: 100, short: true
        })}

        <div class="slider-field">
          <div class="slider-label-row">
            <label>Pillar 3a Earners (2026 Cap)</label>
          </div>
          <div class="segmented-control" data-seg="pillar3aEarners">
            <button type="button" class="seg-btn" data-val="1">1 Earner (7,258)</button>
            <button type="button" class="seg-btn" data-val="2">2 Earners (14,516)</button>
          </div>
        </div>

        ${sliderField({
          id: 'transactionFeePct',
          label: 'Upfront Transfer &amp; Notary Fees',
          tip: 'Handänderungssteuer + notary fees paid in cash at purchase (cannot be mortgaged).',
          min: 0.0, max: 4.5, step: 0.05, unit: '%', scale: 100, short: true
        })}
        ${sliderField({
          id: 'sellingCostPct',
          label: 'Exit Broker &amp; Sale Fees',
          tip: 'Typical Swiss real estate agent & exit transaction cost at sale.',
          min: 0.0, max: 4.0, step: 0.1, unit: '%', scale: 100, short: true
        })}
      </div>
    </details>

    <details class="adv-accordion">
      <summary>Taxes &amp; Eigenmietwert Rules</summary>
      <div class="accordion-body">
        <label class="checkbox-row">
          <span>First-Time Buyer (2029+ Tapering Deduction)</span>
          <input type="checkbox" data-check="isFirstTimeBuyer" />
        </label>
        <label class="checkbox-row">
          <span>Include Exit Costs &amp; Property Gains Tax</span>
          <input type="checkbox" data-check="includeExitTaxes" />
        </label>
        ${sliderField({
          id: 'marginalIncomeTaxPct',
          label: 'Marginal Income Tax Rate',
          tip: 'Combined federal + cantonal + municipal marginal rate.',
          min: 10, max: 45, step: 0.5, unit: '%', scale: 100, short: true
        })}
        ${sliderField({
          id: 'wealthTaxPct',
          label: 'Wealth Tax Rate (Net Worth)',
          tip: 'Annual cantonal/municipal wealth tax on net equity and taxable ETFs.',
          min: 0.0, max: 1.0, step: 0.02, unit: '%', scale: 100, short: true
        })}
        ${sliderField({
          id: 'eigenmietwertPct',
          label: 'Eigenmietwert (% of Price)',
          tip: 'Imputed rental value added to taxable income before 2029 abolition.',
          min: 2.0, max: 5.0, step: 0.1, unit: '%', scale: 100, short: true
        })}
      </div>
    </details>

    <details class="adv-accordion">
      <summary>Maintenance, Rent &amp; Inflation</summary>
      <div class="accordion-body">
        ${sliderField({
          id: 'maintenancePct',
          label: 'Maintenance &amp; Renovation / yr',
          tip: 'Ongoing upkeep, Nebenkosten owner share, and long-term renovation reserve (typically ~1.0%).',
          min: 0.4, max: 2.0, step: 0.05, unit: '%', scale: 100, short: true
        })}
        ${sliderField({
          id: 'rentInflationPct',
          label: 'Annual Rent Inflation',
          tip: 'Expected yearly rent growth (CPI + Referenzzinssatz adjustments).',
          min: 0.0, max: 4.0, step: 0.1, unit: '%', scale: 100, short: true
        })}
        ${sliderField({
          id: 'equityDividendYieldPct',
          label: 'ETF Dividend Yield (Taxable)',
          tip: 'Dividends are taxed as income in Switzerland; capital gains on private ETFs are tax-free.',
          min: 0.0, max: 4.0, step: 0.1, unit: '%', scale: 100, short: true
        })}
        ${sliderField({
          id: 'cpiInflationPct',
          label: 'General CPI Inflation',
          tip: 'Used to deflate future values when "Real CHF" mode is enabled.',
          min: 0.0, max: 4.0, step: 0.1, unit: '%', scale: 100, short: true
        })}
      </div>
    </details>
  `;

  // Bind numeric & range sync
  container.querySelectorAll('[data-field]').forEach((input) => {
    const field = input.dataset.field;
    const scale = Number(input.dataset.scale || 1);
    input.addEventListener('input', (e) => {
      const raw = parseFloat(e.target.value);
      if (!Number.isFinite(raw)) return;
      store.updateField(field, raw / scale);
    });
  });

  // Bind segmented controls
  container.querySelectorAll('.segmented-control').forEach((group) => {
    const key = group.dataset.seg;
    group.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = key === 'pillar3aEarners' ? Number(btn.dataset.val) : btn.dataset.val;
        store.updateField(key, val);
      });
    });
  });

  // Bind checkboxes
  container.querySelectorAll('input[data-check]').forEach((cb) => {
    cb.addEventListener('change', () => {
      store.updateField(cb.dataset.check, cb.checked);
    });
  });
}

function sliderField({ id, label, tip, min, max, step, unit, scale, short = false }) {
  const safeTip = tip.replace(/"/g, '&quot;');
  const safeTitle = label.replace(/"/g, '&quot;');
  return `
    <div class="slider-field">
      <div class="slider-label-row">
        <div class="label-with-tip">
          <label for="num-${id}">${label}</label>
          <button type="button" class="info-tip" data-tip-title="${safeTitle}" data-tip="${safeTip}" aria-label="Explain ${safeTitle}">?</button>
        </div>
        <div class="number-pill ${short ? 'short' : ''}">
          <input id="num-${id}" type="number" data-field="${id}" data-scale="${scale}" min="${min}" max="${max}" step="${step}" />
          <span>${unit}</span>
        </div>
      </div>
      <input id="rng-${id}" type="range" data-field="${id}" data-scale="${scale}" min="${min}" max="${max}" step="${step}" />
    </div>
  `;
}

function syncControlsToState(state) {
  // Sync range & number inputs
  document.querySelectorAll('[data-field]').forEach((el) => {
    const field = el.dataset.field;
    const scale = Number(el.dataset.scale || 1);
    const displayVal = Number((state[field] * scale).toFixed(4));
    if (document.activeElement !== el) {
      el.value = displayVal;
    }
  });

  // Sync segmented buttons
  document.querySelectorAll('.segmented-control').forEach((group) => {
    const key = group.dataset.seg;
    group.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', String(state[key]) === btn.dataset.val);
    });
  });

  // Show/hide BVG share slider when BVG Mode is 'none'
  const bvgWrap = document.getElementById('bvg-share-wrapper');
  if (bvgWrap) bvgWrap.classList.toggle('hidden', state.bvgMode === 'none');

  // Checkboxes
  document.querySelectorAll('input[data-check]').forEach((cb) => {
    cb.checked = Boolean(state[cb.dataset.check]);
  });

  // Utility bar controls
  document.querySelectorAll('#scenario-pills .pill-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.scenario === state.activeScenario);
  });
  document.getElementById('custom-scenario-badge').classList.toggle(
    'hidden',
    state.activeScenario !== 'custom'
  );
  document.getElementById('canton-select').value = state.cantonId;
  document.getElementById('tax-regime-select').value = state.taxRegime;

  const realBtn = document.getElementById('btn-real-chf');
  realBtn.setAttribute('aria-pressed', state.showRealChf ? 'true' : 'false');

  // Horizon labels
  document.querySelectorAll('.horizon-label').forEach((el) => {
    el.textContent = String(state.horizonYears);
  });
  document.getElementById('kpi-horizon-n').textContent = String(state.horizonYears);

  // Mobile trigger summary
  const mobileSum = document.getElementById('mobile-trigger-summary');
  if (mobileSum) {
    mobileSum.innerHTML = `<strong>${formatChf(state.purchasePrice, true)}</strong> &bull; ${Math.round(
      state.downpaymentPct * 100
    )}% down &bull; ${pct(state.mortgageRatePct)}`;
  }
}

/**
 * Updates Sticky Verdict Bar & Mobile Drawer Mini KPIs.
 */
function renderVerdictBar(sim, state) {
  const { kpis } = sim;

  const winnerCard = document.getElementById('kpi-winner-card');
  const winnerBadge = document.getElementById('kpi-winner-badge');
  const winnerDelta = document.getElementById('kpi-winner-delta');
  const winnerSub = document.getElementById('kpi-winner-sub');

  winnerCard.classList.remove('state-buy', 'state-rent');
  winnerBadge.classList.remove('buy', 'rent', 'neutral');

  if (kpis.winner === 'buy') {
    winnerCard.classList.add('state-buy');
    winnerBadge.classList.add('buy');
    winnerBadge.textContent = 'Buying Wins';
  } else if (kpis.winner === 'rent') {
    winnerCard.classList.add('state-rent');
    winnerBadge.classList.add('rent');
    winnerBadge.textContent = 'Rent + ETF Wins';
  } else {
    winnerBadge.classList.add('neutral');
    winnerBadge.textContent = 'Tie';
  }

  const sign = kpis.netWorthDeltaChf >= 0 ? '+' : '';
  winnerDelta.textContent = `${sign}${formatChf(kpis.netWorthDeltaChf)} (${sign}${(
    kpis.netWorthDeltaPct * 100
  ).toFixed(1)}%)`;
  const last = sim.timeline[sim.timeline.length - 1];
  winnerSub.textContent = `Buy ${formatChf(last.buyNetWorth, true)} vs. Rent ${formatChf(
    last.rentPortfolioValue,
    true
  )}`;

  // Cash flow
  const cfDiff = kpis.year1MonthlyCashDiffChf;
  const cfLabel =
    cfDiff >= 0
      ? `Buy +${formatChf(cfDiff)}/mo`
      : `Rent +${formatChf(Math.abs(cfDiff))}/mo`;
  document.getElementById('kpi-cashflow-diff').textContent = cfLabel;
  document.getElementById('kpi-cashflow-sub').textContent = `Buy ${formatChf(
    kpis.year1BuyMonthlyOutflow
  )} (${formatChf(kpis.year1ForcedSavingsMonthly)} savings) vs Rent ${formatChf(
    kpis.year1RentMonthlyOutflow
  )}`;

  // Tragbarkeit
  const tragCard = document.getElementById('kpi-tragbarkeit-card');
  const tragBadge = document.getElementById('kpi-tragbarkeit-badge');
  tragCard.classList.toggle('state-fail', !kpis.tragbarkeitPass);
  tragCard.classList.toggle('state-buy', kpis.tragbarkeitPass);
  tragBadge.className = `kpi-badge ${kpis.tragbarkeitPass ? 'pass' : 'fail'}`;
  tragBadge.textContent = kpis.tragbarkeitPass ? 'PASS' : 'FAIL';
  document.getElementById('kpi-tragbarkeit-pct').textContent = `${(
    kpis.tragbarkeitPct * 100
  ).toFixed(1)}%`;
  document.getElementById('kpi-tragbarkeit-sub').textContent = `Max affordable ~${formatChf(
    kpis.maxAffordablePrice,
    true
  )} (33.3% cap)`;

  // Break-even
  document.getElementById('kpi-breakeven-year').textContent =
    kpis.breakEvenYear !== null ? `Year ${kpis.breakEvenYear}` : `Never (>${state.horizonYears}y)`;
  document.getElementById('kpi-breakeven-sub').textContent =
    kpis.breakEvenYear !== null
      ? 'When Buy equity overtakes Rent+ETF'
      : 'Rent + ETF stays ahead through horizon';

  // Mobile drawer mini KPI strip
  const mini = document.getElementById('drawer-mini-kpis');
  if (mini) {
    mini.textContent = `${winnerBadge.textContent}: ${sign}${formatChf(
      kpis.netWorthDeltaChf,
      true
    )} | Tragbarkeit: ${(kpis.tragbarkeitPct * 100).toFixed(1)}% (${tragBadge.textContent})`;
  }
}

/**
 * Module 1: Rent vs. Buy Charts & Sensitivity Matrix
 */
function renderModule1(sim, state) {
  const tl = sim.timeline;
  const last = tl[tl.length - 1];
  const y1 = tl[1];

  // Summary pills
  document.getElementById('m1-summary-pills').innerHTML = `
    <div class="stat-pill">Upfront Cash: <strong>${formatChf(sim.affordability.upfrontCashRequired)}</strong></div>
    <div class="stat-pill">Yr ${state.horizonYears} Buy Equity: <strong>${formatChf(last.buyNetWorth, true)}</strong></div>
    <div class="stat-pill">Yr ${state.horizonYears} Rent+ETF: <strong>${formatChf(last.rentPortfolioValue, true)}</strong></div>
  `;

  // Net worth trajectory chart
  document.getElementById('legend-networth').innerHTML = `
    <span class="legend-item"><span class="legend-swatch" style="background:#059669;"></span>Buy Net Equity</span>
    <span class="legend-item"><span class="legend-swatch" style="background:#2563eb;"></span>Rent + Invest ETF</span>
  `;
  drawLineChart(document.getElementById('chart-networth'), {
    labels: tl.map((d) => `Yr ${d.year}`),
    series: [
      {
        name: 'Buy Net Equity',
        data: tl.map((d) => d.buyNetWorth),
        color: '#059669',
        fill: 'rgba(5, 150, 105, 0.09)'
      },
      {
        name: 'Rent + ETF',
        data: tl.map((d) => d.rentPortfolioValue),
        color: '#2563eb',
        fill: 'rgba(37, 99, 235, 0.08)'
      }
    ],
    verticalMarker:
      sim.kpis.breakEvenYear !== null
        ? {
            index: sim.kpis.breakEvenYear,
            label: `Break-Even Yr ${sim.kpis.breakEvenYear}`,
            color: '#059669'
          }
        : null
  });

  // Year-1 Monthly Cost Stacked Comparison
  const taxMonthly = (y1.annualHousingTaxImpact - y1.annual3aTaxSaving) / 12;
  drawBarChart(document.getElementById('chart-unrecoverable'), {
    categories: ['Buy (Outflow)', 'Rent (Outflow)'],
    stacked: true,
    yFormatter: (v) => formatChf(v),
    series: [
      {
        name: 'Mortgage Interest / Rent',
        data: [y1.annualInterest / 12, y1.rentMonthlyCashOutflow],
        color: '#334155'
      },
      {
        name: 'Maintenance & Reserve',
        data: [y1.annualMaintenance / 12, 0],
        color: '#f59e0b'
      },
      {
        name: 'Net Housing/3a Tax Delta',
        data: [taxMonthly, 0],
        color: taxMonthly >= 0 ? '#e11d48' : '#10b981'
      },
      {
        name: 'Forced Savings (Amort.)',
        data: [y1.annualAmortisation / 12, 0],
        color: '#059669'
      }
    ]
  });

  // Annual Out-of-Pocket Cash-Flow Chart
  const years = tl.slice(1);
  drawBarChart(document.getElementById('chart-cashflow'), {
    categories: years.map((d) => `Y${d.year}`),
    stacked: false,
    yFormatter: (v) => formatChf(v),
    series: [
      {
        name: 'Buy Monthly Cash Outflow',
        data: years.map((d) => d.buyMonthlyCashOutflow),
        color: '#059669'
      },
      {
        name: 'Rent Monthly Cash Outflow',
        data: years.map((d) => d.rentMonthlyCashOutflow),
        color: '#2563eb'
      }
    ]
  });

  // 5x5 Sensitivity Matrix
  const matrix = computeSensitivityMatrix(state);
  let tableHtml = `<table class="matrix-table"><thead><tr><th>Prop \\ Stock</th>`;
  for (const eq of matrix.equityRates) {
    tableHtml += `<th>${(eq * 100).toFixed(1)}% ETF</th>`;
  }
  tableHtml += `</tr></thead><tbody>`;
  for (const row of matrix.rows) {
    tableHtml += `<tr><th>${(row.propRate * 100).toFixed(1)}% Prop</th>`;
    for (const cell of row.cells) {
      const isClosest =
        Math.abs(cell.propRate - state.propertyAppreciationPct) < 0.004 &&
        Math.abs(cell.eqRate - state.equityReturnPct) < 0.008;
      const cls = cell.deltaChf >= 0 ? 'buy' : 'rent';
      const prefix = cell.deltaChf >= 0 ? '+' : '';
      tableHtml += `<td class="matrix-cell ${cls} ${isClosest ? 'active-cell' : ''}">${prefix}${formatChf(
        cell.deltaChf,
        true
      )}</td>`;
    }
    tableHtml += `</tr>`;
  }
  tableHtml += `</tbody></table>`;
  document.getElementById('sensitivity-matrix').innerHTML = tableHtml;
}

/**
 * Module 2: Financing & Tragbarkeit Simulator
 */
function renderModule2(sim, state) {
  const aff = sim.affordability;
  const tragPct = aff.tragbarkeitPct * 100;
  const fillPct = Math.min(100, (tragPct / 50) * 100);
  const limitPos = (33.33 / 50) * 100;

  const badge = document.getElementById('m2-trag-badge');
  badge.className = `kpi-badge ${aff.tragbarkeitPass ? 'pass' : 'fail'}`;
  badge.textContent = aff.tragbarkeitPass ? 'PASS' : 'FAIL';

  const barColor =
    tragPct <= 30 ? '#059669' : tragPct <= 33.34 ? '#d97706' : '#e11d48';

  document.getElementById('m2-trag-meter').innerHTML = `
    <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;">
      <span>Theoretical Cost / Gross Income</span>
      <strong class="mono">${tragPct.toFixed(1)}%</strong>
    </div>
    <div class="meter-track">
      <div class="meter-fill" style="width:${fillPct}%;background:${barColor};"></div>
      <div class="meter-limit-line" style="left:${limitPos}%;">
        <span class="meter-limit-label">33.3% Bank Limit</span>
      </div>
    </div>
    ${
      aff.tragbarkeitPass
        ? `<div class="alert-box pass">Passes Swiss underwriting! Max affordable price at current downpayment: <strong>${formatChf(
            aff.maxAffordablePrice
          )}</strong>.</div>`
        : `<div class="alert-box fail">Exceeds 33.3% limit. You need either <strong>+${formatChf(
            aff.extraDownpaymentNeeded
          )} extra downpayment</strong> or gross household income of <strong>${formatChf(
            aff.requiredIncomeToPass
          )}/yr</strong>.</div>`
    }
  `;

  document.getElementById('m2-trag-breakdown').innerHTML = `
    <div class="data-row"><span class="lbl">5% Imputed Interest (${formatChf(aff.initialMortgageChf, true)})</span><span class="val">${formatChf(aff.imputedInterest)} / yr</span></div>
    <div class="data-row"><span class="lbl">1% Theoretical Maintenance</span><span class="val">${formatChf(aff.theoreticalMaintenance)} / yr</span></div>
    <div class="data-row"><span class="lbl">2nd Mortgage Amortisation (${state.amortisationYears}y)</span><span class="val">${formatChf(aff.mandatoryAmortisation)} / yr</span></div>
    <div class="data-row"><span class="lbl"><strong>Total Bank Stress Cost</strong></span><span class="val">${formatChf(aff.totalTheoreticalAnnualCost)} / yr</span></div>
    <div class="data-row"><span class="lbl">Actual Year-1 Cash Cost (@ ${pct(state.mortgageRatePct)})</span><span class="val">${formatChf(aff.actualYear1CashCost)} / yr</span></div>
  `;

  // Rate shock output
  const saronFrac = saronSharePct / 100;
  const fixedFrac = 1 - saronFrac;
  const shockedBlendedRate = saronFrac * (rateShockPct / 100) + fixedFrac * state.mortgageRatePct;
  const currentMonthlyInt = (aff.initialMortgageChf * state.mortgageRatePct) / 12;
  const shockedMonthlyInt = (aff.initialMortgageChf * shockedBlendedRate) / 12;

  document.getElementById('m2-shock-output').innerHTML = `
    <div class="mini-stat-box">
      <div class="lbl">Current Blended Rate</div>
      <div class="val">${pct(state.mortgageRatePct)}</div>
    </div>
    <div class="mini-stat-box">
      <div class="lbl">Shocked Blended Rate</div>
      <div class="val">${pct(shockedBlendedRate)}</div>
    </div>
    <div class="mini-stat-box">
      <div class="lbl">Current Interest / mo</div>
      <div class="val">${formatChf(currentMonthlyInt)}</div>
    </div>
    <div class="mini-stat-box">
      <div class="lbl">Shocked Interest / mo</div>
      <div class="val" style="color:${shockedMonthlyInt > currentMonthlyInt ? '#e11d48' : '#059669'};">
        ${formatChf(shockedMonthlyInt)}
      </div>
    </div>
  `;

  // Capital Stack Bar
  const hardTag = document.getElementById('m2-hard-equity-tag');
  const hardOk = aff.hardEquityPass && aff.totalEquityPass;
  hardTag.textContent = hardOk
    ? `Valid: ${(aff.hardEquityPct * 100).toFixed(1)}% Hard Equity (>=10%)`
    : !aff.totalEquityPass
    ? `Warning: Total downpayment < 20%`
    : `Warning: Hard equity < 10%`;
  hardTag.style.color = hardOk ? '#059669' : '#e11d48';

  const totalBar = aff.price + aff.transactionFeesChf;
  const w1 = (aff.mortgageTranche1 / totalBar) * 100;
  const w2 = (aff.mortgageTranche2 / totalBar) * 100;
  const wb = (aff.bvgChf / totalBar) * 100;
  const wh = (aff.hardEquityChf / totalBar) * 100;
  const wf = (aff.transactionFeesChf / totalBar) * 100;

  document.getElementById('m2-capital-stack').innerHTML = `
    <div class="stack-bar">
      <div class="stack-seg" style="width:${w1}%;background:#1e293b;" title="1st Mortgage">1st (${Math.round((aff.mortgageTranche1 / aff.price) * 100)}%)</div>
      ${w2 > 0 ? `<div class="stack-seg" style="width:${w2}%;background:#475569;" title="2nd Mortgage">2nd (${Math.round((aff.mortgageTranche2 / aff.price) * 100)}%)</div>` : ''}
      ${wb > 0 && state.bvgMode === 'withdrawal' ? `<div class="stack-seg" style="width:${wb}%;background:#7c3aed;" title="2nd Pillar">BVG</div>` : ''}
      <div class="stack-seg" style="width:${wh}%;background:#059669;" title="Hard Equity">Cash (${Math.round(aff.hardEquityPct * 100)}%)</div>
      ${wf > 0.4 ? `<div class="stack-seg" style="width:${wf}%;background:#f59e0b;" title="Fees">Fees</div>` : ''}
    </div>
    <div class="stack-legend">
      <span><strong>1st Mortgage:</strong> ${formatChf(aff.mortgageTranche1)}</span>
      <span><strong>2nd Mortgage (to amortise):</strong> ${formatChf(aff.mortgageTranche2)}</span>
      <span><strong>Hard Cash Equity:</strong> ${formatChf(aff.hardEquityChf)}</span>
      <span><strong>Transaction Fees:</strong> ${formatChf(aff.transactionFeesChf)}</span>
      ${aff.bvgWithdrawalTax > 0 ? `<span><strong>BVG Withdrawal Tax:</strong> ${formatChf(aff.bvgWithdrawalTax)}</span>` : ''}
      <span><strong>Total Upfront Cash Needed:</strong> ${formatChf(aff.upfrontCashRequired)}</span>
    </div>
  `;

  // 3-Column 2nd Pillar Strategy Comparison
  const modes = [
    {
      id: 'none',
      title: 'No 2nd Pillar',
      note: '100% cash/3a downpayment. Full pension untouched; lowest debt.'
    },
    {
      id: 'withdrawal',
      title: 'BVG Withdrawal (Vorbezug)',
      note: 'Cuts mortgage debt, triggers upfront withdrawal tax, blocks BVG buybacks until repaid.'
    },
    {
      id: 'pledge',
      title: 'BVG Pledge (Verpfändung)',
      note: 'Keeps pension compounding tax-free with no withdrawal tax; higher mortgage LTV.'
    }
  ];

  const cardsHtml = modes
    .map((m) => {
      const mSim = runRentVsBuySimulation({ ...state, bvgMode: m.id });
      const mAff = mSim.affordability;
      const mLast = mSim.timeline[mSim.timeline.length - 1];
      const selected = state.bvgMode === m.id;
      return `
        <div class="strategy-card ${selected ? 'selected' : ''}" data-bvg-card="${m.id}">
          <h4>
            <span>${m.title}</span>
            ${selected ? '<span class="kpi-badge pass">Active</span>' : ''}
          </h4>
          <p class="strategy-note">${m.note}</p>
          <div class="data-list">
            <div class="data-row"><span class="lbl">Upfront Cash</span><span class="val">${formatChf(mAff.upfrontCashRequired, true)}</span></div>
            <div class="data-row"><span class="lbl">Total Mortgage</span><span class="val">${formatChf(mAff.initialMortgageChf, true)}</span></div>
            <div class="data-row"><span class="lbl">BVG Tax</span><span class="val">${formatChf(mAff.bvgWithdrawalTax)}</span></div>
            <div class="data-row"><span class="lbl">Yr ${state.horizonYears} Net Worth</span><span class="val">${formatChf(mLast.buyNetWorth, true)}</span></div>
          </div>
        </div>
      `;
    })
    .join('');

  const cardsWrap = document.getElementById('m2-bvg-cards');
  cardsWrap.innerHTML = cardsHtml;
  cardsWrap.querySelectorAll('[data-bvg-card]').forEach((card) => {
    card.addEventListener('click', () => store.updateField('bvgMode', card.dataset.bvgCard));
  });
}

/**
 * Module 3: Direct vs. Indirect Amortisation
 */
function renderModule3(state) {
  const res = compareAmortisationStrategies(state);
  const winnerLabel = res.winner === 'indirect_3a' ? 'Indirect (Pillar 3a) Wins' : 'Direct Amortisation Wins';
  const adv = res.indirectAdvantageChf;

  document.getElementById('m3-summary-banner').innerHTML = `
    <div class="mini-stat-box">
      <div class="lbl">Verdict at Year ${state.horizonYears}</div>
      <div class="val" style="color:${res.winner === 'indirect_3a' ? '#059669' : '#2563eb'};">${winnerLabel}</div>
    </div>
    <div class="mini-stat-box">
      <div class="lbl">Indirect Advantage (Net of 3a Tax)</div>
      <div class="val">${adv >= 0 ? '+' : ''}${formatChf(adv)}</div>
    </div>
    <div class="mini-stat-box">
      <div class="lbl">Break-Even Mortgage Rate</div>
      <div class="val">${(res.breakEvenMortgageRate * 100).toFixed(2)}%</div>
    </div>
  `;

  document.getElementById('legend-amort').innerHTML = `
    <span class="legend-item"><span class="legend-swatch" style="background:#059669;"></span>Indirect (Pillar 3a)</span>
    <span class="legend-item"><span class="legend-swatch" style="background:#2563eb;"></span>Direct Amortisation</span>
  `;

  drawLineChart(document.getElementById('chart-amortisation'), {
    labels: res.indirectTimeline.map((d) => `Yr ${d.year}`),
    series: [
      {
        name: 'Indirect (3a) Net Wealth',
        data: res.indirectTimeline.map((d) => d.netWealth),
        color: '#059669',
        fill: 'rgba(5, 150, 105, 0.08)'
      },
      {
        name: 'Direct Net Wealth',
        data: res.directTimeline.map((d) => d.netWealth),
        color: '#2563eb'
      }
    ]
  });

  drawLineChart(document.getElementById('chart-amort-balances'), {
    labels: res.indirectTimeline.map((d) => `Yr ${d.year}`),
    series: [
      {
        name: 'Direct Remaining Debt',
        data: res.directTimeline.map((d) => d.mortgage),
        color: '#64748b',
        dashed: true
      },
      {
        name: 'Indirect Remaining Debt',
        data: res.indirectTimeline.map((d) => d.mortgage),
        color: '#0f172a'
      },
      {
        name: 'Pillar 3a Balance (After Exit Tax)',
        data: res.indirectTimeline.map((d) => d.pillar3a),
        color: '#7c3aed',
        fill: 'rgba(124, 58, 237, 0.08)'
      }
    ]
  });

  const overflowHtml =
    res.overflowAmount > 0
      ? `<div class="alert-box info">Mandatory amortisation (${formatChf(
          res.scheduledAnnualAmort
        )}/yr) exceeds your 3a cap (${formatChf(
          res.annual3aCap
        )}/yr). The excess <strong>${formatChf(
          res.overflowAmount
        )}/yr</strong> is automatically paid directly.</div>`
      : `<div class="alert-box pass">100% of your mandatory 2nd-mortgage amortisation (${formatChf(
          res.scheduledAnnualAmort
        )}/yr) fits inside your ${formatChf(res.annual3aCap)}/yr Pillar 3a cap.</div>`;

  document.getElementById('m3-arbitrage-details').innerHTML = `
    <div class="data-row"><span class="lbl">Cumulative Tax Savings (Indirect vs Direct)</span><span class="val">${res.cumulativeTaxSavingsDelta >= 0 ? '+' : ''}${formatChf(res.cumulativeTaxSavingsDelta)}</span></div>
    <div class="data-row"><span class="lbl">3a Equity Return vs. Mortgage Rate</span><span class="val">${pct(state.pillar3aReturnPct)} vs. ${pct(state.mortgageRatePct)}</span></div>
    <div class="data-row"><span class="lbl">Indirect Final Net Wealth</span><span class="val">${formatChf(res.indirectFinalNetWorth)}</span></div>
    <div class="data-row"><span class="lbl">Direct Final Net Wealth</span><span class="val">${formatChf(res.directFinalNetWorth)}</span></div>
    <div class="data-row"><span class="lbl">Direct Beats Indirect Above Mortgage Rate</span><span class="val">${(res.breakEvenMortgageRate * 100).toFixed(2)}%</span></div>
    ${overflowHtml}
  `;
}

/**
 * Module 4: 5x Leverage & Investment Opportunity
 */
function renderModule4(sim, state) {
  const lev = analyzeLeverageAndOpportunity(state, sim);
  const years = lev.timeline.slice(1);

  document.getElementById('legend-leverage').innerHTML = `
    <span class="legend-item"><span class="legend-swatch" style="background:#7c3aed;"></span>Leverage Multiple (Left)</span>
    <span class="legend-item"><span class="legend-swatch" style="background:#059669;"></span>Annual Home ROE % (Right)</span>
  `;

  drawLineChart(document.getElementById('chart-leverage-roe'), {
    labels: years.map((d) => `Yr ${d.year}`),
    yFormatter: (v) => `${v.toFixed(1)}x`,
    series: [
      {
        name: 'Effective Leverage',
        data: years.map((d) => d.effectiveLeverage),
        color: '#7c3aed',
        fill: 'rgba(124, 58, 237, 0.08)'
      }
    ],
    yRightSeries: [
      {
        name: 'Annual ROE %',
        data: years.map((d) => d.annualRoePct),
        color: '#059669'
      }
    ],
    yRightFormatter: (v) => `${(v * 100).toFixed(1)}%`
  });

  // Crash Stress Chart
  const crashSeries = [
    {
      name: 'Buy Baseline',
      data: lev.timeline.map((d) => d.buyNetWorth),
      color: '#059669'
    },
    {
      name: 'Buy: 1990s Housing Crash (-20%)',
      data: lev.propertyCrashTimeline.map((d) => d.buyNetWorth),
      color: '#e11d48',
      dashed: true
    },
    {
      name: 'Rent + 1x ETF Baseline',
      data: lev.timeline.map((d) => d.rentPortfolioValue),
      color: '#2563eb'
    },
    {
      name: 'Rent + ETF: Yr-1 Crash (-25%)',
      data: lev.equityCrashTimeline.map((d) => d.rentPortfolioValue),
      color: '#f59e0b',
      dashed: true
    }
  ];

  if (showLombardBenchmark) {
    crashSeries.push({
      name: 'Rent + 1.3x Lombard ETF',
      data: lev.lombardSeries,
      color: '#7c3aed'
    });
  }

  document.getElementById('legend-crash').innerHTML = crashSeries
    .map(
      (s) =>
        `<span class="legend-item"><span class="legend-swatch" style="background:${s.color};"></span>${s.name}</span>`
    )
    .join('');

  drawLineChart(document.getElementById('chart-crash-stress'), {
    labels: lev.timeline.map((d) => `Yr ${d.year}`),
    series: crashSeries
  });

  // Marginal CHF 100k Allocator
  const alloc = lev.marginalAllocator;
  const etfWins = alloc.etfAdvantageChf >= 0;
  document.getElementById('m4-allocator-card').innerHTML = `
    <p class="panel-desc" style="margin-bottom:10px;">Expected Year-${state.horizonYears} value of investing an extra <strong>CHF 100,000</strong>:</p>
    <div class="allocator-grid">
      <div class="allocator-option ${!etfWins ? 'winner' : ''}">
        <div class="lbl" style="font-size:11px;color:var(--text-muted);">Extra Downpayment (Risk-Free)</div>
        <div class="val mono" style="font-size:17px;font-weight:700;margin:4px 0;">${formatChf(alloc.extraDownFinalValue)}</div>
        <div style="font-size:11.5px;color:var(--text-secondary);">After-tax debt yield: ${pct(alloc.effectiveAfterTaxMortgageYield)}/yr</div>
      </div>
      <div class="allocator-option ${etfWins ? 'winner' : ''}">
        <div class="lbl" style="font-size:11px;color:var(--text-muted);">Global Equity ETF</div>
        <div class="val mono" style="font-size:17px;font-weight:700;margin:4px 0;">${formatChf(alloc.extraEtfFinalValue)}</div>
        <div style="font-size:11.5px;color:var(--text-secondary);">Net after dividend/wealth tax: ${pct(alloc.netEtfReturn)}/yr</div>
      </div>
    </div>
    <div class="alert-box ${etfWins ? 'info' : 'pass'}">
      ${
        etfWins
          ? `Investing the extra CHF 100k in global equities beats paying down debt by <strong>+${formatChf(
              alloc.etfAdvantageChf
            )}</strong> (subject to market volatility).`
          : `Paying down extra debt beats equities by <strong>+${formatChf(
              -alloc.etfAdvantageChf
            )}</strong> risk-free.`
      }
    </div>
  `;

  // Diagnostics
  const crashAlert =
    lev.maxCrashLtv >= 1.0
      ? `<div class="alert-box fail">In a -20% housing crash, LTV peaks at <strong>${(
          lev.maxCrashLtv * 100
        ).toFixed(1)}%</strong> (negative equity in Yr ${
          lev.negativeEquityYear
        }, triggering collateral top-up / <em>Nachschusspflicht</em> risk).</div>`
      : lev.maxCrashLtv > 0.8
      ? `<div class="alert-box info">In a -20% housing crash, LTV peaks at <strong>${(
          lev.maxCrashLtv * 100
        ).toFixed(1)}%</strong> (breaching the 80% bank threshold at renewal).</div>`
      : `<div class="alert-box pass">Your equity buffer keeps LTV below 80% even in a -20% housing downturn (peak ${(
          lev.maxCrashLtv * 100
        ).toFixed(1)}%).</div>`;

  document.getElementById('m4-diagnostics').innerHTML = `
    <div class="data-row"><span class="lbl">Year-1 Leverage Multiple</span><span class="val">${lev.year1Leverage.toFixed(2)}&times;</span></div>
    <div class="data-row"><span class="lbl">Year-${state.horizonYears} Leverage Multiple</span><span class="val">${lev.finalLeverage.toFixed(2)}&times;</span></div>
    <div class="data-row"><span class="lbl">Year-1 Return on Home Equity (ROE)</span><span class="val">${(lev.year1RoePct * 100).toFixed(1)}%</span></div>
    <div class="data-row"><span class="lbl">Year-${state.horizonYears} ROE</span><span class="val">${(lev.finalRoePct * 100).toFixed(1)}%</span></div>
    ${crashAlert}
  `;
}

/**
 * Full render pass triggered on state changes, tab switches, or resizes.
 */
function renderAll() {
  const state = store.getState();
  syncControlsToState(state);

  const sim = runRentVsBuySimulation(state);
  renderVerdictBar(sim, state);

  if (activeTab === 'compare') renderModule1(sim, state);
  else if (activeTab === 'financing') renderModule2(sim, state);
  else if (activeTab === 'amortisation') renderModule3(state);
  else if (activeTab === 'leverage') renderModule4(sim, state);
}

function initEventHandlers() {
  // Scenario pills
  document.querySelectorAll('#scenario-pills .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => store.applyScenario(btn.dataset.scenario));
  });

  // Canton & Tax regime selects
  document.getElementById('canton-select').addEventListener('change', (e) => {
    store.applyCanton(e.target.value);
    const c = CANTON_PRESETS[e.target.value];
    if (c && c.notes) showToast(`${c.name}: ${c.notes}`);
  });

  document.getElementById('tax-regime-select').addEventListener('change', (e) => {
    store.updateField('taxRegime', e.target.value);
  });

  // Real CHF toggle
  document.getElementById('btn-real-chf').addEventListener('click', () => {
    store.updateField('showRealChf', !store.getState().showRealChf);
  });

  // Share & Reset
  document.getElementById('btn-share').addEventListener('click', async () => {
    const url = store.buildShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      showToast('Shareable scenario URL copied to clipboard!');
    } catch {
      window.history.replaceState({}, '', url);
      showToast('Updated browser URL with scenario parameters.');
    }
  });

  document.getElementById('btn-reset').addEventListener('click', () => {
    store.reset();
    showToast('Reset all assumptions to Swiss Historical defaults.');
  });

  // Module tabs
  document.querySelectorAll('.module-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      activeTab = tab.dataset.tab;
      document.querySelectorAll('.module-tab').forEach((t) => {
        const active = t.dataset.tab === activeTab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      document.querySelectorAll('.tab-panel').forEach((p) => {
        p.classList.toggle('active', p.id === `panel-${activeTab}`);
      });
      renderAll();
    });
  });

  // Module 2 local rate shock controls
  const saronInput = document.getElementById('m2-saron-share');
  const shockInput = document.getElementById('m2-shock-rate');
  saronInput.addEventListener('input', () => {
    saronSharePct = Number(saronInput.value);
    document.getElementById('m2-saron-share-val').textContent = `${saronSharePct}%`;
    renderAll();
  });
  shockInput.addEventListener('input', () => {
    rateShockPct = Number(shockInput.value);
    document.getElementById('m2-shock-rate-val').textContent = `${rateShockPct.toFixed(2)}%`;
    renderAll();
  });

  // Module 4 Lombard toggle
  const lombardBtn = document.getElementById('btn-lombard-toggle');
  lombardBtn.addEventListener('click', () => {
    showLombardBenchmark = !showLombardBenchmark;
    lombardBtn.setAttribute('aria-pressed', showLombardBenchmark ? 'true' : 'false');
    renderAll();
  });

  // Mobile drawer controls
  const sidebar = document.getElementById('inputs-sidebar');
  const backdrop = document.getElementById('drawer-backdrop');
  const closeDrawer = () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('open');
  };
  document.getElementById('btn-open-drawer').addEventListener('click', () => {
    sidebar.classList.add('open');
    backdrop.classList.add('open');
  });
  document.getElementById('btn-close-drawer').addEventListener('click', closeDrawer);
  backdrop.addEventListener('click', closeDrawer);
}

/**
 * Keeps CSS --header-h matched to the actual rendered height of .utility-bar
 * so sticky sidebar height and scrolling never clip when header wraps.
 */
function initHeaderHeightSync() {
  const header = document.querySelector('.utility-bar');
  if (!header) return;
  const sync = () => {
    const h = Math.ceil(header.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--header-h', `${h}px`);
  };
  sync();
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(sync).observe(header);
  } else {
    window.addEventListener('resize', sync);
  }
}

/**
 * Interactive term explanation popover for all (?) buttons.
 */
function initTermPopover() {
  const pop = document.createElement('div');
  pop.className = 'term-popover';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-live', 'polite');
  pop.innerHTML = `
    <div class="term-popover-head">
      <span class="term-popover-title"></span>
      <button type="button" class="term-popover-close" aria-label="Close explanation">&times;</button>
    </div>
    <p class="term-popover-body"></p>
  `;
  document.body.appendChild(pop);

  const titleEl = pop.querySelector('.term-popover-title');
  const bodyEl = pop.querySelector('.term-popover-body');
  const closeBtn = pop.querySelector('.term-popover-close');
  let activeTrigger = null;

  function closePopover() {
    pop.classList.remove('visible');
    if (activeTrigger) {
      activeTrigger.classList.remove('active');
      activeTrigger = null;
    }
  }

  function openPopover(btn) {
    if (activeTrigger === btn && pop.classList.contains('visible')) {
      closePopover();
      return;
    }
    if (activeTrigger) activeTrigger.classList.remove('active');
    activeTrigger = btn;
    btn.classList.add('active');

    titleEl.textContent = btn.dataset.tipTitle || 'Explanation';
    bodyEl.textContent = btn.dataset.tip || '';
    pop.classList.add('visible');

    const rect = btn.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = rect.right + 10;
    if (left + popRect.width > vw - 12) {
      left = Math.max(12, rect.left - popRect.width - 10);
    }
    if (left + popRect.width > vw - 12) {
      left = Math.max(12, vw - popRect.width - 12);
    }

    let top = rect.top - 8;
    if (top + popRect.height > vh - 12) {
      top = Math.max(12, vh - popRect.height - 12);
    }

    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  document.addEventListener('click', (e) => {
    const tipBtn = e.target.closest('.info-tip');
    if (tipBtn) {
      e.preventDefault();
      e.stopPropagation();
      openPopover(tipBtn);
      return;
    }
    if (!pop.contains(e.target)) {
      closePopover();
    }
  });

  closeBtn.addEventListener('click', closePopover);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePopover();
  });
  const scrollBox = document.querySelector('.sidebar-scroll');
  if (scrollBox) scrollBox.addEventListener('scroll', closePopover, { passive: true });
}

/**
 * Instant hover/focus explanation cards for Scenario presets, Real CHF toggle, and Tax Law.
 */
function initUtilityHoverCards() {
  const card = document.createElement('div');
  card.className = 'hover-card';
  card.setAttribute('role', 'tooltip');
  card.innerHTML = `<div class="hover-card-title"></div><div class="hover-card-body"></div>`;
  document.body.appendChild(card);

  const titleEl = card.querySelector('.hover-card-title');
  const bodyEl = card.querySelector('.hover-card-body');

  function getHoverContent(target) {
    const state = store.getState();

    if (target.id === 'btn-real-chf') {
      const cpi = state.cpiInflationPct;
      const n = state.horizonYears;
      const purchasingPower = Math.round(100000 / Math.pow(1 + cpi, n));
      return {
        title: state.showRealChf
          ? 'Real CHF Mode: ON (Today\'s Purchasing Power)'
          : 'Real CHF Mode: OFF (Nominal Future CHF)',
        html: `
          <p style="margin:0;">Toggles between <strong>Nominal CHF</strong> (actual future francs) and <strong>Real CHF</strong> (deflated by cumulative CPI inflation back to Year 0 purchasing power).</p>
          <ul>
            <li><strong>Current CPI assumption:</strong> ${(cpi * 100).toFixed(1)}%/yr</li>
            <li><strong>Example at Year ${n}:</strong> CHF 100,000 nominal = <strong>${formatChf(purchasingPower)}</strong> in today's CHF.</li>
            <li>Useful for comparing long-term net worth without inflation distortion.</li>
          </ul>
        `
      };
    }

    if (target.id === 'tax-regime-wrap') {
      return {
        title: 'Swiss Eigenmietwert Tax Regime',
        html: `
          <p style="margin:0;">Swiss voters approved abolishing imputed rental value (<em>Eigenmietwert</em>), effective <strong>Jan 1, 2029</strong>:</p>
          <ul>
            <li><strong>2026 &rarr; 2029+ Transition:</strong> Taxes Eigenmietwert &amp; allows interest/maintenance deductions until 2028, then switches to post-2029 rules.</li>
            <li><strong>Post-2029 Abolition:</strong> Removes Eigenmietwert, maintenance, and general interest deductions (retains 10y tapering first-time buyer deduction if enabled).</li>
          </ul>
        `
      };
    }

    const scenId = target.dataset?.scenario;
    if (scenId && SCENARIO_PRESETS[scenId]) {
      const p = SCENARIO_PRESETS[scenId];
      const o = p.overrides;
      const shockHtml =
        scenId === 'market_crash'
          ? `
            <li><strong>Housing Crash (Yrs 1&ndash;4):</strong> Property drops <strong>-5.4%/yr</strong> (~<strong>-20%</strong> cumulative), then recovers at <strong>+${(o.propertyAppreciationPct * 100).toFixed(1)}%/yr</strong> from Yr 5.</li>
            <li><strong>Equity Crash (Yrs 1&ndash;2):</strong> Stocks drop <strong>-25%</strong> in Yr 1 (Pillar 3a <strong>-18%</strong>), rebound <strong>+12%</strong> in Yr 2 (3a <strong>+9%</strong>), then resume <strong>+${(o.equityReturnPct * 100).toFixed(1)}%/yr</strong> (3a <strong>+${(o.pillar3aReturnPct * 100).toFixed(1)}%</strong>).</li>
          `
          : `
            <li><strong>Property growth:</strong> ${(o.propertyAppreciationPct * 100).toFixed(1)}%/yr | <strong>Stock return:</strong> ${(o.equityReturnPct * 100).toFixed(1)}%/yr</li>
            <li><strong>Pillar 3a return:</strong> ${(o.pillar3aReturnPct * 100).toFixed(1)}%/yr</li>
          `;

      return {
        title: `${p.label} Scenario`,
        html: `
          <p style="margin:0;">${p.description}</p>
          <ul>
            ${shockHtml}
            <li><strong>Mortgage rate:</strong> ${(o.mortgageRatePct * 100).toFixed(2)}% | <strong>Rent inflation:</strong> ${(o.rentInflationPct * 100).toFixed(1)}%/yr</li>
            <li><strong>Maintenance:</strong> ${(o.maintenancePct * 100).toFixed(1)}%/yr | <strong>CPI:</strong> ${(o.cpiInflationPct * 100).toFixed(1)}%/yr</li>
          </ul>
        `
      };
    }

    return null;
  }

  function showCard(target) {
    const info = getHoverContent(target);
    if (!info) return;
    titleEl.textContent = info.title;
    bodyEl.innerHTML = info.html;
    card.classList.add('visible');

    const rect = target.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = rect.left;
    if (left + cardRect.width > vw - 12) {
      left = Math.max(12, vw - cardRect.width - 12);
    }
    let top = rect.bottom + 8;
    if (top + cardRect.height > vh - 12) {
      top = Math.max(12, rect.top - cardRect.height - 8);
    }
    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
  }

  function hideCard() {
    card.classList.remove('visible');
  }

  const targets = [
    ...document.querySelectorAll('#scenario-pills .pill-btn'),
    document.getElementById('btn-real-chf'),
    document.getElementById('tax-regime-wrap')
  ].filter(Boolean);

  for (const el of targets) {
    el.addEventListener('mouseenter', () => showCard(el));
    el.addEventListener('mouseleave', hideCard);
    el.addEventListener('focusin', () => showCard(el));
    el.addEventListener('focusout', hideCard);
  }
}

// Bootstrap Application
initHeaderHeightSync();
buildSidebarInputs();
initEventHandlers();
initTermPopover();
initUtilityHoverCards();
store.subscribe(renderAll);
attachChartResizeObserver(() => renderAll());
renderAll();
