/**
 * Vista de Asesor Financiero y Distribución Gráfica de Cuentas de Gastos.
 */
class AdvisorView extends BaseView {
  /** @override */
  render(state) {
    const report = this.app.advisor.analyze(state);
    const scoreBadge = report.score >= 80 ? 'badge-success' : report.score >= 55 ? 'badge-warning' : 'badge-danger';
    const accountsMap = new Map(state.accounts.map((a) => [a.id, a]));
    const primary = state.settings.currency || 'CRC';

    const monthExpenses = state.transactions
      .filter((t) => (t.date || '').startsWith(state.currentMonth) && t instanceof ExpenseTransaction);

    const byCategory = state.categories
      .filter((c) => c.type === 'expense')
      .map((cat) => {
        const spent = monthExpenses
          .filter((t) => t.categoryId === cat.id)
          .reduce((sum, t) => sum + this.toPrimary(t.amount, t.currency || accountsMap.get(t.accountId)?.currency || primary), 0);
        return { cat, spent };
      })
      .filter((item) => item.spent > 0)
      .sort((a, b) => b.spent - a.spent);

    const donutSegments = byCategory.map((item) => ({
      name: `${item.cat.icon} ${item.cat.name}`,
      value: item.spent,
      color: item.cat.color
    }));

    return `
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🧠 Diagnóstico Financiero</h2>
          <span class="badge ${scoreBadge}">Salud: ${report.score}/100</span>
        </div>
        <div class="list-stack">
          ${report.insights.map((item) => `
            <div class="advice-card ${item.level}">
              <div class="advice-title">${this.escapeHTML(item.title)}</div>
              <div class="advice-detail">${this.escapeHTML(item.detail)}</div>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🍩 Distribución de Gastos del Mes</h2>
          <button class="section-action" id="editExpenseAccountsBtn">Cuentas de gastos</button>
        </div>
        ${donutSegments.length
          ? ChartRenderer.renderDonutSVG(donutSegments, (v) => this.formatMoney(v))
          : this.renderEmpty('Registra gastos este mes para ver el gráfico por categoría.')}
        ${this.renderExpenseTotalFooter(state)}
      </section>
    `;
  }

  /** @override */
  bindEvents(container) {
    container.querySelector('#editExpenseAccountsBtn')?.addEventListener('click', () => {
      this.app.modals.openCategoriesModal();
    });
  }
}
