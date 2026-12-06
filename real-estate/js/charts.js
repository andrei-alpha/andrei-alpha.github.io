/**
 * Lightweight, high-DPI HTML5 Canvas charting utilities with interactive hover tooltips.
 */

const chartRegistry = new WeakMap();

export function formatChf(val, compact = false) {
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);
  if (compact) {
    if (abs >= 1_000_000) return `${sign}CHF ${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 10_000) return `${sign}CHF ${Math.round(abs / 1000)}k`;
  }
  return `${sign}CHF ${Math.round(abs).toLocaleString('en-CH')}`;
}

function getOrCreateTooltip(canvas) {
  const box = canvas.parentElement;
  let tip = box.querySelector('.chart-tooltip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'chart-tooltip';
    tip.style.cssText =
      'position:absolute;pointer-events:none;z-index:20;background:rgba(15,23,42,0.94);color:#fff;' +
      'padding:8px 10px;border-radius:8px;font-size:11.5px;line-height:1.45;display:none;' +
      'box-shadow:0 6px 18px rgba(0,0,0,0.2);min-width:140px;';
    box.appendChild(tip);
  }
  return tip;
}

function setupCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.parentElement.getBoundingClientRect();
  const width = Math.max(260, Math.floor(rect.width));
  const height = Math.max(180, Math.floor(rect.height));
  if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
    canvas.width = width * dpr;
    canvas.height = height * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height };
}

/**
 * Multi-series Line / Area Chart with optional secondary right axis,
 * vertical break-even marker, and horizontal threshold lines.
 */
export function drawLineChart(canvas, config) {
  if (!canvas) return;
  chartRegistry.set(canvas, { type: 'line', config });
  renderLineChart(canvas, config, null);

  if (!canvas.dataset.boundHover) {
    canvas.dataset.boundHover = '1';
    canvas.addEventListener('mousemove', (e) => {
      const reg = chartRegistry.get(canvas);
      if (!reg || reg.type !== 'line') return;
      const rect = canvas.getBoundingClientRect();
      renderLineChart(canvas, reg.config, {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      });
    });
    canvas.addEventListener('mouseleave', () => {
      const reg = chartRegistry.get(canvas);
      if (!reg || reg.type !== 'line') return;
      const tip = getOrCreateTooltip(canvas);
      tip.style.display = 'none';
      renderLineChart(canvas, reg.config, null);
    });
  }
}

function renderLineChart(canvas, config, hoverPos) {
  const { ctx, width, height } = setupCanvas(canvas);
  const {
    labels,
    series,
    yFormatter = (v) => formatChf(v, true),
    yRightSeries = [],
    yRightFormatter = (v) => `${(v * 100).toFixed(1)}%`,
    verticalMarker = null,
    horizontalLines = []
  } = config;

  const hasRightAxis = yRightSeries.length > 0;
  const pad = {
    top: 16,
    right: hasRightAxis ? 56 : 18,
    bottom: 28,
    left: 66
  };
  const plotW = Math.max(40, width - pad.left - pad.right);
  const plotH = Math.max(40, height - pad.top - pad.bottom);

  ctx.clearRect(0, 0, width, height);

  // Left axis bounds
  let minY = Infinity;
  let maxY = -Infinity;
  for (const s of series) {
    for (const v of s.data) {
      if (v < minY) minY = v;
      if (v > maxY) maxY = v;
    }
  }
  for (const hl of horizontalLines) {
    if (!hl.rightAxis) {
      if (hl.value < minY) minY = hl.value;
      if (hl.value > maxY) maxY = hl.value;
    }
  }
  if (!Number.isFinite(minY)) {
    minY = 0;
    maxY = 100;
  }
  if (minY > 0) minY = 0;
  const yRange = Math.max(1, maxY - minY);
  maxY += yRange * 0.08;
  if (minY < 0) minY -= yRange * 0.06;

  // Right axis bounds
  let minR = 0;
  let maxR = 1;
  if (hasRightAxis) {
    minR = Infinity;
    maxR = -Infinity;
    for (const s of yRightSeries) {
      for (const v of s.data) {
        if (v < minR) minR = v;
        if (v > maxR) maxR = v;
      }
    }
    if (minR > 0) minR = 0;
    const rRange = Math.max(0.01, maxR - minR);
    maxR += rRange * 0.1;
  }

  const n = Math.max(1, labels.length - 1);
  const xAt = (idx) => pad.left + (idx / n) * plotW;
  const yAt = (val) => pad.top + ((maxY - val) / Math.max(1e-6, maxY - minY)) * plotH;
  const yRightAt = (val) => pad.top + ((maxR - val) / Math.max(1e-6, maxR - minR)) * plotH;

  // Horizontal gridlines & left Y labels
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.font = '11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#64748b';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  const ticks = 5;
  for (let i = 0; i <= ticks; i++) {
    const val = minY + ((maxY - minY) * i) / ticks;
    const y = yAt(val);
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();
    ctx.fillText(yFormatter(val), pad.left - 8, y);

    if (hasRightAxis) {
      const rVal = minR + ((maxR - minR) * i) / ticks;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillText(yRightFormatter(rVal), pad.left + plotW + 8, y);
      ctx.restore();
    }
  }

  // X-axis labels (collision-free spacing)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const maxTicks = Math.max(3, Math.floor(plotW / 56));
  const step = Math.max(1, Math.ceil(labels.length / maxTicks));
  let lastLabelX = -Infinity;
  for (let i = 0; i < labels.length; i++) {
    const isLast = i === labels.length - 1;
    const isTick = i % step === 0;
    if (!isTick && !isLast) continue;
    const lx = xAt(i);
    if (!isLast && lx - lastLabelX < 44) continue;
    if (isLast && lx - lastLabelX < 36) continue;
    // Also skip a tick that is too close to the final label
    if (!isLast && xAt(labels.length - 1) - lx < 36) continue;
    ctx.fillText(String(labels[i]), lx, pad.top + plotH + 8);
    lastLabelX = lx;
  }

  // Optional horizontal reference lines
  for (const hl of horizontalLines) {
    const y = hl.rightAxis ? yRightAt(hl.value) : yAt(hl.value);
    ctx.save();
    ctx.strokeStyle = hl.color || '#dc2626';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();
    ctx.fillStyle = hl.color || '#dc2626';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.font = '600 10.5px Inter, sans-serif';
    ctx.fillText(hl.label, pad.left + 6, y - 4);
    ctx.restore();
  }

  // Vertical break-even annotation
  if (verticalMarker && verticalMarker.index >= 0 && verticalMarker.index <= n) {
    const vx = xAt(verticalMarker.index);
    ctx.save();
    ctx.strokeStyle = verticalMarker.color || '#059669';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(vx, pad.top);
    ctx.lineTo(vx, pad.top + plotH);
    ctx.stroke();
    ctx.fillStyle = verticalMarker.color || '#059669';
    ctx.font = '600 11px Inter, sans-serif';
    ctx.textAlign = vx > pad.left + plotW * 0.72 ? 'right' : 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(verticalMarker.label, vx + (vx > pad.left + plotW * 0.72 ? -5 : 5), pad.top + 4);
    ctx.restore();
  }

  // Draw left-axis series
  const drawSeriesLine = (s, yFn) => {
    ctx.save();
    if (s.fill) {
      ctx.beginPath();
      s.data.forEach((v, idx) => {
        const x = xAt(idx);
        const y = yFn(v);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineTo(xAt(s.data.length - 1), yFn(minY > 0 ? minY : 0));
      ctx.lineTo(xAt(0), yFn(minY > 0 ? minY : 0));
      ctx.closePath();
      ctx.fillStyle = s.fill;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width || 2.4;
    if (s.dashed) ctx.setLineDash([5, 4]);
    s.data.forEach((v, idx) => {
      const x = xAt(idx);
      const y = yFn(v);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
  };

  for (const s of series) drawSeriesLine(s, yAt);
  for (const s of yRightSeries) drawSeriesLine(s, yRightAt);

  // Hover Crosshair & Tooltip
  const tip = getOrCreateTooltip(canvas);
  if (hoverPos && hoverPos.x >= pad.left && hoverPos.x <= pad.left + plotW) {
    const ratio = (hoverPos.x - pad.left) / plotW;
    const idx = Math.max(0, Math.min(labels.length - 1, Math.round(ratio * n)));
    const cx = xAt(idx);

    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, pad.top);
    ctx.lineTo(cx, pad.top + plotH);
    ctx.stroke();

    for (const s of series) {
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(cx, yAt(s.data[idx]), 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    for (const s of yRightSeries) {
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(cx, yRightAt(s.data[idx]), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    let html = `<div style="font-weight:700;margin-bottom:4px;border-bottom:1px solid rgba(255,255,255,0.16);padding-bottom:3px;">${labels[idx]}</div>`;
    for (const s of series) {
      html += `<div style="display:flex;justify-content:space-between;gap:12px;">
        <span style="color:#cbd5e1;"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${s.color};margin-right:5px;"></span>${s.name}</span>
        <strong style="font-family:var(--font-mono);">${yFormatter(s.data[idx])}</strong>
      </div>`;
    }
    for (const s of yRightSeries) {
      html += `<div style="display:flex;justify-content:space-between;gap:12px;">
        <span style="color:#cbd5e1;"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${s.color};margin-right:5px;"></span>${s.name}</span>
        <strong style="font-family:var(--font-mono);">${yRightFormatter(s.data[idx])}</strong>
      </div>`;
    }

    tip.innerHTML = html;
    tip.style.display = 'block';
    const tipX = cx + 14 + 170 > width ? cx - 175 : cx + 14;
    tip.style.left = `${Math.max(6, tipX)}px`;
    tip.style.top = `${Math.max(8, Math.min(height - 90, hoverPos.y - 20))}px`;
  } else {
    tip.style.display = 'none';
  }
}

/**
 * Grouped or Stacked Vertical Bar Chart with hover tooltip.
 */
export function drawBarChart(canvas, config) {
  if (!canvas) return;
  chartRegistry.set(canvas, { type: 'bar', config });
  renderBarChart(canvas, config, null);

  if (!canvas.dataset.boundHover) {
    canvas.dataset.boundHover = '1';
    canvas.addEventListener('mousemove', (e) => {
      const reg = chartRegistry.get(canvas);
      if (!reg || reg.type !== 'bar') return;
      const rect = canvas.getBoundingClientRect();
      renderBarChart(canvas, reg.config, {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      });
    });
    canvas.addEventListener('mouseleave', () => {
      const reg = chartRegistry.get(canvas);
      if (!reg || reg.type !== 'bar') return;
      getOrCreateTooltip(canvas).style.display = 'none';
      renderBarChart(canvas, reg.config, null);
    });
  }
}

function renderBarChart(canvas, config, hoverPos) {
  const { ctx, width, height } = setupCanvas(canvas);
  const {
    categories,
    series,
    stacked = false,
    yFormatter = (v) => formatChf(v, true)
  } = config;

  const pad = { top: 16, right: 16, bottom: 28, left: 66 };
  const plotW = Math.max(40, width - pad.left - pad.right);
  const plotH = Math.max(40, height - pad.top - pad.bottom);

  ctx.clearRect(0, 0, width, height);

  let maxY = 0;
  let minY = 0;
  for (let i = 0; i < categories.length; i++) {
    if (stacked) {
      let posSum = 0;
      let negSum = 0;
      for (const s of series) {
        const v = s.data[i] || 0;
        if (v >= 0) posSum += v;
        else negSum += v;
      }
      maxY = Math.max(maxY, posSum);
      minY = Math.min(minY, negSum);
    } else {
      for (const s of series) {
        const v = s.data[i] || 0;
        maxY = Math.max(maxY, v);
        minY = Math.min(minY, v);
      }
    }
  }
  maxY = Math.max(100, maxY * 1.12);
  if (minY < 0) minY *= 1.1;

  const yAt = (val) => pad.top + ((maxY - val) / Math.max(1e-6, maxY - minY)) * plotH;
  const zeroY = yAt(0);

  // Gridlines
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.font = '11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#64748b';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  for (let i = 0; i <= 4; i++) {
    const val = minY + ((maxY - minY) * i) / 4;
    const y = yAt(val);
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();
    ctx.fillText(yFormatter(val), pad.left - 8, y);
  }

  const count = Math.max(1, categories.length);
  const groupW = plotW / count;
  const maxTicks = Math.max(3, Math.floor(plotW / 56));
  const labelStep = Math.max(1, Math.ceil(count / maxTicks));

  let hoveredIdx = -1;
  if (hoverPos && hoverPos.x >= pad.left && hoverPos.x <= pad.left + plotW) {
    hoveredIdx = Math.max(0, Math.min(count - 1, Math.floor((hoverPos.x - pad.left) / groupW)));
  }

  let lastBarLabelX = -Infinity;
  for (let i = 0; i < count; i++) {
    const gx = pad.left + i * groupW;
    if (i === hoveredIdx) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.04)';
      ctx.fillRect(gx, pad.top, groupW, plotH);
    }

    if (stacked) {
      const barW = Math.min(48, groupW * 0.56);
      const bx = gx + (groupW - barW) / 2;
      let posAcc = 0;
      let negAcc = 0;
      for (const s of series) {
        const v = s.data[i] || 0;
        if (v === 0) continue;
        ctx.fillStyle = s.color;
        if (v >= 0) {
          const yTop = yAt(posAcc + v);
          const yBot = yAt(posAcc);
          ctx.fillRect(bx, yTop, barW, Math.max(1, yBot - yTop));
          posAcc += v;
        } else {
          const yTop = yAt(negAcc);
          const yBot = yAt(negAcc + v);
          ctx.fillRect(bx, yTop, barW, Math.max(1, yBot - yTop));
          negAcc += v;
        }
      }
    } else {
      const barCount = series.length;
      const innerPad = groupW * 0.16;
      const barW = Math.max(3, (groupW - innerPad * 2) / barCount - 2);
      series.forEach((s, sIdx) => {
        const v = s.data[i] || 0;
        const bx = gx + innerPad + sIdx * (barW + 2);
        const yVal = yAt(v);
        const top = Math.min(yVal, zeroY);
        const h = Math.max(1, Math.abs(zeroY - yVal));
        ctx.fillStyle = s.color;
        ctx.fillRect(bx, top, barW, h);
      });
    }

    const isLast = i === count - 1;
    const isTick = i % labelStep === 0;
    const lx = gx + groupW / 2;
    const lastCenter = pad.left + (count - 1) * groupW + groupW / 2;
    if ((isTick || isLast) && lx - lastBarLabelX >= 36 && (isLast || lastCenter - lx >= 36)) {
      ctx.fillStyle = '#64748b';
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(String(categories[i]), lx, pad.top + plotH + 8);
      lastBarLabelX = lx;
    }
  }

  const tip = getOrCreateTooltip(canvas);
  if (hoveredIdx >= 0) {
    let html = `<div style="font-weight:700;margin-bottom:4px;border-bottom:1px solid rgba(255,255,255,0.16);padding-bottom:3px;">${categories[hoveredIdx]}</div>`;
    for (const s of series) {
      const v = s.data[hoveredIdx] || 0;
      html += `<div style="display:flex;justify-content:space-between;gap:12px;">
        <span style="color:#cbd5e1;"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${s.color};margin-right:5px;"></span>${s.name}</span>
        <strong style="font-family:var(--font-mono);">${yFormatter(v)}</strong>
      </div>`;
    }
    tip.innerHTML = html;
    tip.style.display = 'block';
    const tipX = hoverPos.x + 14 + 170 > width ? hoverPos.x - 175 : hoverPos.x + 14;
    tip.style.left = `${Math.max(6, tipX)}px`;
    tip.style.top = `${Math.max(8, Math.min(height - 90, hoverPos.y - 20))}px`;
  } else {
    tip.style.display = 'none';
  }
}

export function attachChartResizeObserver(onResize) {
  const ro = new ResizeObserver(() => onResize());
  document.querySelectorAll('.chart-box').forEach((el) => ro.observe(el));
  return ro;
}
