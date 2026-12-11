/**
 * Vista de Compras a Tasa Cero, Mensualidades, Préstamos y Simulador de Pagos Anticipados.
 */
class PlansView extends BaseView {
  /** @override */
  render(state) {
    const zeroPlans = state.plans.filter((p) => p instanceof ZeroRatePlan);
    const loans = state.plans.filter((p) => p instanceof LoanPlan);

    const activePlans = state.plans.filter((p) => !p.isCompleted());
    const totalPending = activePlans.reduce((s, p) => s + this.toPrimary(p.getRemainingBalance(), p.currency), 0);
    const totalMonthlyQuota = activePlans.reduce((s, p) => s + this.toPrimary(p.getMonthlyPayment(), p.currency), 0);

    return `
      <section class="card hero-balance">
        <div class="hero-label">Saldo Pendiente en Cuotas y Préstamos</div>
        <div class="hero-amount">${this.formatMoney(totalPending)}</div>
        <div class="kpi-grid">
          <div class="kpi-box">
            <span class="kpi-title">Cuota mensual total</span>
            <span class="kpi-value">${this.formatMoney(totalMonthlyQuota)}</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-title">Planes activos</span>
            <span class="kpi-value">${activePlans.length}</span>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🛍️ Compras a Tasa Cero / Mensualidades</h2>
          <button class="section-action" id="addZeroRateBtn">+ Agregar</button>
        </div>
        <div class="list-stack">
          ${zeroPlans.length
            ? zeroPlans.map((p) => this._renderPlanCard(p)).join('')
            : this.renderEmpty('Agrega compras a tasa cero o mensualidades sin interés para llevar el control de tus cuotas.')}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🏦 Préstamos y Pagos Anticipados</h2>
          <button class="section-action" id="addLoanBtn">+ Agregar</button>
        </div>
        <div class="list-stack">
          ${loans.length
            ? loans.map((p) => this._renderPlanCard(p)).join('')
            : this.renderEmpty('Registra préstamos bancarios o de asociación y calcula cuánto ahorras con abonos anticipados.')}
        </div>
      </section>
    `;
  }

  /** @private */
  _renderPlanCard(plan) {
    const quota = plan.getMonthlyPayment();
    const remaining = plan.getRemainingBalance();
    const pct = plan.getProgressPercent();
    const isLoan = plan instanceof LoanPlan;
    const completed = plan.isCompleted();

    const linked = plan.linkedAccountId ? this.app.getAccountById(plan.linkedAccountId) : null;
    const isCardLinked = linked instanceof CreditCardAccount;

    return `
      <div class="list-item" style="flex-direction:column; align-items:stretch;" data-plan-id="${this.escapeHTML(plan.id)}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div class="item-left">
            <div class="item-avatar">${isLoan ? '🏛️' : '🛍️'}</div>
            <div class="item-info">
              <div class="item-title">${this.escapeHTML(plan.name)}</div>
              <div class="item-sub">
                ${linked ? `${linked.icon} ${this.escapeHTML(linked.name)} · ` : ''}Cuota ${plan.monthsPaid}/${plan.monthsTotal} ·
                ${isLoan ? `${plan.annualInterestRate}% anual` : '0% Tasa Cero'}
                (${plan.currency})
              </div>
            </div>
          </div>
          <div class="item-right">
            <div class="${completed ? 'amount-income' : 'amount-expense'}">
              ${completed ? 'Liquidado' : this.formatMoney(remaining, plan.currency)}
            </div>
            <div class="item-sub">Cuota: ${this.formatMoney(quota, plan.currency)}</div>
          </div>
        </div>

        <div class="progress-track">
          <div class="progress-fill ${completed ? 'success' : ''}" style="width:${pct}%"></div>
        </div>

        <div class="btn-row" style="margin-top:8px;">
          ${!completed ? `
            <button class="btn btn-sm btn-primary" style="flex:1;" data-pay-plan="${this.escapeHTML(plan.id)}">
              ${isCardLinked ? '💳 Cargar cuota a tarjeta' : '✓ Pagar cuota'}
            </button>
          ` : ''}
          <button class="btn btn-sm btn-secondary" style="flex:1;" data-sim-plan="${this.escapeHTML(plan.id)}">
            🧮 Pago anticipado
          </button>
        </div>
      </div>
    `;
  }

  /** @override */
  bindEvents(container) {
    container.querySelector('#addZeroRateBtn')?.addEventListener('click', () => {
      this.app.modals.openPlanModal(null, 'zero_rate');
    });
    container.querySelector('#addLoanBtn')?.addEventListener('click', () => {
      this.app.modals.openPlanModal(null, 'loan');
    });

    container.querySelectorAll('[data-pay-plan]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.app.modals.openPayPlanModal(btn.dataset.payPlan);
      });
    });

    container.querySelectorAll('[data-sim-plan]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.app.modals.openPrepaymentModal(btn.dataset.simPlan);
      });
    });

    container.querySelectorAll('[data-plan-id]').forEach((el) => {
      el.addEventListener('click', () => this.app.modals.openPlanModal(el.dataset.planId));
    });
  }
}
