/**
 * Vista principal estilo BlueCoins: Patrimonio neto consolidado,
 * gráfico comparativo Ingresos vs Gastos, tendencia de 6 meses y control presupuestario.
 */
class DashboardView extends BaseView {
  /** @override */
  render(state) {
    const report = this.app.advisor.analyze(state);
    const monthTx = state.transactions
      .filter((t) => (t.date || '').startsWith(state.currentMonth))
      .sort((a, b) => b.date.localeCompare(a.date));

    const recentTx = monthTx.slice(0, 5);
    const budgetHtml = this._renderBudgetControl(state, monthTx);
    const trendSeries = this._buildSixMonthSeries(state);
    const topInsight = report.insights[0];

    const hasMultiBank = report.bankCRC !== 0 && report.bankUSD !== 0;

    return `
      <section class="card hero-balance">
        <div class="hero-label">
          <span>Disponible Real · Bancos y Efectivo (${report.primaryCurrency})</span>
          <span>TC: ₡${state.settings.exchangeRate || 510}/$1</span>
        </div>
        <div class="hero-amount" style="margin-bottom:${hasMultiBank ? '2px' : '12px'};">
          ${this.formatMoney(report.bankLiquid)}
        </div>
        ${hasMultiBank ? `
          <div class="item-sub" style="color:rgba(255,255,255,0.78); margin-bottom:10px;">
            Colones: ${this.formatMoney(report.bankCRC, 'CRC')} · Dólares: ${this.formatMoney(report.bankUSD, 'USD')}
          </div>
        ` : ''}
        <div class="kpi-grid">
          <div class="kpi-box">
            <span class="kpi-title">Patrimonio Neto</span>
            <span class="kpi-value" style="color:#93c5fd;">${this.formatMoney(report.netWorth)}</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-title">Asociación Solidarista</span>
            <span class="kpi-value" style="color:#6ee7b7;">${this.formatMoney(report.associationTotal)}</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-title">Total Activos</span>
            <span class="kpi-value">${this.formatMoney(report.assets)}</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-title">Deudas (Tarjetas + Cuotas)</span>
            <span class="kpi-value" style="color:#fca5a5;">${this.formatMoney(report.debt)}</span>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📊 Ingresos vs Gastos (Mes)</h2>
          <span class="badge ${report.netSavings >= 0 ? 'badge-success' : 'badge-danger'}">
            Ahorro: ${report.savingsRate}%
          </span>
        </div>
        ${ChartRenderer.renderIncomeVsExpense(report.totalIncome, report.totalExpense, (v) => this.formatMoney(v))}
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📈 Tendencia Últimos 6 Meses</h2>
        </div>
        ${ChartRenderer.renderMonthlyTrendSVG(trendSeries)}
      </section>

      ${topInsight ? `
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">🧠 Asesor Financiero</h2>
            <button class="section-action" id="goAdvisorBtn">Ver análisis (${report.score}/100)</button>
          </div>
          <div class="advice-card ${topInsight.level}">
            <div class="advice-title">${this.escapeHTML(topInsight.title)}</div>
            <div class="advice-detail">${this.escapeHTML(topInsight.detail)}</div>
          </div>
        </section>
      ` : ''}

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Control de Cuentas de Gastos</h2>
          <button class="section-action" id="manageCategoriesBtn">Configurar</button>
        </div>
        ${budgetHtml}
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Últimos Movimientos</h2>
          <button class="section-action" id="goTransactionsBtn">Ver todos</button>
        </div>
        <div class="list-stack">
          ${recentTx.length
            ? recentTx.map((tx) => this.renderTransactionRow(tx)).join('')
            : this.renderEmpty('No hay movimientos este mes. Toca + para registrar uno.')}
        </div>
      </section>
    `;
  }

  /** @private */
  _buildSixMonthSeries(state) {
    const [year, month] = state.currentMonth.split('-').map(Number);
    const accountsMap = new Map(state.accounts.map((a) => [a.id, a]));
    const primary = state.settings.currency || 'CRC';
    const shortMonths = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    const series = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(year, month - 1 - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const txs = state.transactions.filter((t) => (t.date || '').startsWith(ym));

      const income = txs
        .filter((t) => t instanceof IncomeTransaction)
        .reduce((s, t) => s + this.toPrimary(t.amount, t.currency || accountsMap.get(t.accountId)?.currency || primary), 0);

      const expense = txs
        .filter((t) => t instanceof ExpenseTransaction)
        .reduce((s, t) => s + this.toPrimary(t.amount, t.currency || accountsMap.get(t.accountId)?.currency || primary), 0);

      series.push({ label: shortMonths[d.getMonth()], income, expense });
    }
    return series;
  }

  /** @private */
  _renderBudgetControl(state, monthTx) {
    const accountsMap = new Map(state.accounts.map((a) => [a.id, a]));
    const primary = state.settings.currency || 'CRC';
    const expenseCats = state.categories.filter((c) => c.type === 'expense');

    if (expenseCats.length === 0) {
      return this.renderEmpty('Crea cuentas de gastos para controlar tus límites mensuales.');
    }

    const rows = expenseCats.map((cat) => {
      const spent = monthTx
        .filter((t) => t instanceof ExpenseTransaction && t.categoryId === cat.id)
        .reduce((sum, t) => sum + this.toPrimary(t.amount, t.currency || accountsMap.get(t.accountId)?.currency || primary), 0);

      if (spent === 0 && cat.monthlyBudget === 0) return '';

      const pct = cat.monthlyBudget > 0 ? Math.min(100, Math.round((spent / cat.monthlyBudget) * 100)) : 0;
      const barClass = pct >= 100 ? 'danger' : pct >= 80 ? 'warning' : 'success';

      return `
        <div style="margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; font-size:0.84rem;">
            <span>${cat.icon} <strong>${this.escapeHTML(cat.name)}</strong></span>
            <span>
              ${this.formatMoney(spent)}
              ${cat.monthlyBudget > 0 ? `/ ${this.formatMoney(cat.monthlyBudget)}` : ''}
            </span>
          </div>
          ${cat.monthlyBudget > 0 ? `
            <div class="progress-track">
              <div class="progress-fill ${barClass}" style="width:${pct}%"></div>
            </div>
          ` : ''}
        </div>
      `;
    }).filter(Boolean);

    const totalBudget = expenseCats.reduce((s, c) => s + (c.monthlyBudget || 0), 0);
    const body = rows.length
      ? rows.join('')
      : this.renderEmpty('Configura un presupuesto en tus cuentas de gastos o registra un gasto.');

    return `${body}${this.renderExpenseTotalFooter(state, totalBudget)}`;
  }

  /** @override */
  bindEvents(container) {
    container.querySelector('#goAdvisorBtn')?.addEventListener('click', () => this.app.navigate('advisor'));
    container.querySelector('#goTransactionsBtn')?.addEventListener('click', () => this.app.navigate('transactions'));
    container.querySelector('#manageCategoriesBtn')?.addEventListener('click', () => this.app.modals.openCategoriesModal());

    container.querySelectorAll('[data-tx-id]').forEach((el) => {
      el.addEventListener('click', () => this.app.modals.openTransactionModal(el.dataset.txId));
    });
  }
}
