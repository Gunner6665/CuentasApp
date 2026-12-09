/**
 * Generador de gráficos SVG ligeros (100% offline, sin dependencias externas).
 * Respeta variables CSS de temas diurnos y nocturnos.
 */
class ChartRenderer {
  /**
   * Gráfico comparativo visual de Ingresos vs Gastos del mes actual.
   * @param {number} income
   * @param {number} expense
   * @param {Function} formatFn
   * @returns {string}
   */
  static renderIncomeVsExpense(income, expense, formatFn) {
    const maxVal = Math.max(1, income, expense);
    const inPct = Math.round((income / maxVal) * 100);
    const exPct = Math.round((expense / maxVal) * 100);
    const diff = income - expense;

    return `
      <div class="chart-wrap">
        <div style="margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:4px;">
            <span>🟢 <strong>Ingresos</strong></span>
            <span class="amount-income">${formatFn(income)}</span>
          </div>
          <div class="progress-track" style="height:12px;">
            <div class="progress-fill success" style="width:${inPct}%"></div>
          </div>
        </div>

        <div style="margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:4px;">
            <span>🔴 <strong>Egresos / Gastos</strong></span>
            <span class="amount-expense">${formatFn(expense)}</span>
          </div>
          <div class="progress-track" style="height:12px;">
            <div class="progress-fill danger" style="width:${exPct}%"></div>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; font-size:0.82rem; padding-top:8px; border-top:1px solid var(--border);">
          <span class="item-sub">Diferencia neta del mes</span>
          <strong class="${diff >= 0 ? 'amount-income' : 'amount-expense'}">
            ${diff >= 0 ? '+' : ''}${formatFn(diff)}
          </strong>
        </div>
      </div>
    `;
  }

  /**
   * Gráfico SVG de barras agrupadas para los últimos 6 meses (Ingresos vs Gastos).
   * @param {Array<{label: string, income: number, expense: number}>} series
   * @returns {string}
   */
  static renderMonthlyTrendSVG(series) {
    const width = 360;
    const height = 150;
    const padBottom = 24;
    const chartH = height - padBottom - 10;
    const maxVal = Math.max(1, ...series.flatMap((s) => [s.income, s.expense]));
    const groupW = width / series.length;

    const bars = series.map((item, idx) => {
      const x0 = idx * groupW + groupW * 0.18;
      const barW = groupW * 0.28;
      const inH = Math.max(2, (item.income / maxVal) * chartH);
      const exH = Math.max(2, (item.expense / maxVal) * chartH);
      const inY = 10 + (chartH - inH);
      const exY = 10 + (chartH - exH);

      return `
        <rect x="${x0.toFixed(1)}" y="${inY.toFixed(1)}" width="${barW.toFixed(1)}" height="${inH.toFixed(1)}" rx="4" fill="#10b981" />
        <rect x="${(x0 + barW + 4).toFixed(1)}" y="${exY.toFixed(1)}" width="${barW.toFixed(1)}" height="${exH.toFixed(1)}" rx="4" fill="#ef4444" />
        <text x="${(idx * groupW + groupW / 2).toFixed(1)}" y="${height - 6}" text-anchor="middle" fill="var(--text-muted)" font-size="10">${item.label}</text>
      `;
    }).join('');

    return `
      <div class="chart-wrap">
        <svg viewBox="0 0 ${width} ${height}" width="100%" height="150" role="img" aria-label="Tendencia de ingresos y gastos">
          <line x1="0" y1="${10 + chartH}" x2="${width}" y2="${10 + chartH}" stroke="var(--border)" stroke-width="1" />
          ${bars}
        </svg>
        <div class="chart-legend">
          <span><span class="legend-dot" style="background:#10b981;"></span>Ingresos</span>
          <span><span class="legend-dot" style="background:#ef4444;"></span>Egresos</span>
        </div>
      </div>
    `;
  }

  /**
   * Gráfico de dona SVG para distribución de gastos por categoría.
   * @param {Array<{name: string, value: number, color: string}>} segments
   * @param {Function} formatFn
   * @returns {string}
   */
  static renderDonutSVG(segments, formatFn) {
    const total = segments.reduce((s, item) => s + item.value, 0);
    if (total <= 0) return '';

    const size = 136;
    const cx = size / 2;
    const cy = size / 2;
    const radius = 48;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const palette = ['#2563eb', '#f97316', '#10b981', '#8b5cf6', '#ec4899', '#06b6d4', '#eab308'];

    const circles = segments.map((seg, i) => {
      const pct = seg.value / total;
      const dash = pct * circumference;
      const color = seg.color || palette[i % palette.length];
      const el = `
        <circle cx="${cx}" cy="${cy}" r="${radius}" fill="transparent"
          stroke="${color}" stroke-width="18"
          stroke-dasharray="${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}"
          transform="rotate(-90 ${cx} ${cy})" />
      `;
      offset += dash;
      return el;
    }).join('');

    const legend = segments.slice(0, 5).map((seg, i) => {
      const color = seg.color || palette[i % palette.length];
      const pct = Math.round((seg.value / total) * 100);
      return `
        <div style="display:flex; justify-content:space-between; font-size:0.78rem; margin-bottom:4px;">
          <span><span class="legend-dot" style="background:${color};"></span>${seg.name} (${pct}%)</span>
          <strong>${formatFn(seg.value)}</strong>
        </div>
      `;
    }).join('');

    return `
      <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap;">
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="flex-shrink:0;">
          ${circles}
          <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="var(--text)" font-size="11" font-weight="700">100%</text>
        </svg>
        <div style="flex:1; min-width:160px;">${legend}</div>
      </div>
    `;
  }
}
