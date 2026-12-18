/**
 * Vista de Cuentas Bancarias, Asociación Solidarista (con intereses) y Tarjetas de Crédito (con puntos).
 */
class AccountsView extends BaseView {
  /** @override */
  render(state) {
    const banks = state.accounts.filter((a) => a instanceof BankAccount);
    const associations = state.accounts.filter((a) => a instanceof AssociationAccount);
    const cards = state.accounts.filter((a) => a instanceof CreditCardAccount);

    return `
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🏦 Bancos, Ahorros y Efectivo</h2>
          <button class="section-action" id="addBankBtn">+ Agregar cuenta</button>
        </div>
        <div class="list-stack">
          ${banks.length
            ? banks.map((acc) => this._renderBankItem(acc)).join('')
            : this.renderEmpty('Aún no tienes cuentas bancarias o efectivo.')}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🏛️ Asociación Solidarista</h2>
          <button class="section-action" id="addAssocBtn">+ Agregar cuenta</button>
        </div>
        <div class="list-stack">
          ${associations.length
            ? associations.map((acc) => this._renderAssociationItem(acc)).join('')
            : this.renderEmpty('Agrega tus cuentas de la Asociación (Ahorro Obrero, Patronal, Navideño) y controla sus intereses.')}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">💳 Tarjetas de Crédito y Puntos</h2>
          <button class="section-action" id="addCardBtn">+ Agregar tarjeta</button>
        </div>
        <div class="list-stack">
          ${cards.length
            ? cards.map((card) => this._renderCardItem(card, state)).join('')
            : this.renderEmpty('Agrega tus tarjetas para controlar límites, fechas de corte/pago y puntos.')}
        </div>
      </section>
    `;
  }

  /** @private */
  _renderBankItem(acc) {
    const digits = acc.lastFour ? ` ••${acc.lastFour}` : '';
    const institution = acc.institution ? `${acc.institution} · ` : '';

    return `
      <div class="list-item" data-account-id="${this.escapeHTML(acc.id)}">
        <div class="item-left">
          <div class="item-avatar" style="background:${acc.color}22;">${acc.icon}</div>
          <div class="item-info">
            <div class="item-title">${this.escapeHTML(acc.name)}${this.escapeHTML(digits)}</div>
            <div class="item-sub">${this.escapeHTML(institution + acc.getTypeLabel())} (${acc.currency})</div>
          </div>
        </div>
        <div class="item-right">
          <div class="${acc.balance >= 0 ? 'amount-income' : 'amount-expense'}">
            ${this.formatMoney(acc.balance, acc.currency)}
          </div>
        </div>
      </div>
    `;
  }

  /** @private */
  _renderAssociationItem(acc) {
    const monthlyInt = acc.getEstimatedMonthlyInterest();
    const annualInt = acc.getEstimatedAnnualInterest();

    return `
      <div class="list-item" style="flex-direction:column; align-items:stretch;" data-account-id="${this.escapeHTML(acc.id)}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <div class="item-left">
            <div class="item-avatar" style="background:${acc.color}22;">${acc.icon}</div>
            <div class="item-info">
              <div class="item-title">${this.escapeHTML(acc.name)}</div>
              <div class="item-sub">
                ${this.escapeHTML(acc.institution || 'Asociación')} · ${this.escapeHTML(acc.subAccountType)} · ${acc.annualInterestRate}% anual
              </div>
            </div>
          </div>
          <div class="item-right">
            <div class="amount-income">${this.formatMoney(acc.balance, acc.currency)}</div>
            <div class="item-sub">${acc.currency}</div>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; padding-top:8px; border-top:1px solid var(--border); font-size:0.76rem;">
          <span class="item-sub">
            Interés est.: <strong>${this.formatMoney(monthlyInt, acc.currency)}/mes</strong> · ${this.formatMoney(annualInt, acc.currency)}/año
          </span>
          <button class="btn btn-sm btn-secondary" data-interest-acc="${this.escapeHTML(acc.id)}">+ Interés</button>
        </div>
      </div>
    `;
  }

  /** @private */
  _renderCardItem(card, state) {
    const rate = state?.settings?.exchangeRate || 510;
    const linkedPlans = (state?.plans || []).filter((p) => p.linkedAccountId === card.id && !p.isCompleted());
    const committedPlans = linkedPlans.reduce(
      (sum, p) => sum + Account.convertCurrency(p.getRemainingBalance(), p.currency, card.currency, rate),
      0
    );
    const util = card.getUtilizationPercent();
    const barClass = util >= 70 ? 'danger' : util >= 30 ? 'warning' : 'success';
    const available = card.getAvailableBalance();
    const netAvailable = Math.max(0, available - committedPlans);
    const billing = card.getBillingSummary(state?.transactions || []);
    const digits = card.lastFour ? ` ••${card.lastFour}` : '';

    return `
      <div class="list-item" style="flex-direction:column; align-items:stretch;" data-account-id="${this.escapeHTML(card.id)}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <div class="item-left">
            <div class="item-avatar" style="background:${card.color}22;">${card.icon}</div>
            <div class="item-info">
              <div class="item-title">${this.escapeHTML(card.name)}${this.escapeHTML(digits)}</div>
              <div class="item-sub">
                ${this.escapeHTML(card.institution || 'Tarjeta')} (${card.currency}) · Corte ${card.cutOffDay} · Pago ${card.dueDay}
              </div>
            </div>
          </div>
          <div class="item-right">
            <div class="amount-expense">${this.formatMoney(card.balance, card.currency)}</div>
            <div class="item-sub">Disp: ${this.formatMoney(linkedPlans.length ? netAvailable : available, card.currency)}</div>
          </div>
        </div>

        <div class="progress-track">
          <div class="progress-fill ${barClass}" style="width:${Math.min(100, util)}%"></div>
        </div>

        <div class="kpi-grid" style="margin-top:8px; gap:8px;">
          <div class="kpi-box light" style="padding:7px 9px; cursor:pointer;" data-edit-cutoff="${this.escapeHTML(card.id)}" title="Toca para editar el corte">
            <span class="item-sub" style="display:flex; justify-content:space-between; align-items:center;">
              <span>A pagar corte (${billing.lastCutDate.slice(5)})</span>
              <span>✏️</span>
            </span>
            <strong class="amount-expense" style="font-size:0.86rem;">${this.formatMoney(billing.toPayAtCutOff, card.currency)}</strong>
          </div>
          <div class="kpi-box light" style="padding:7px 9px;">
            <span class="item-sub" style="display:block;">Próx. corte (${billing.nextCutDate.slice(5)})</span>
            <strong style="font-size:0.86rem;">${this.formatMoney(billing.nextCutAccumulated, card.currency)}</strong>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px; font-size:0.76rem; gap:6px; flex-wrap:wrap;">
          <span class="item-sub">Límite: ${this.formatMoney(card.creditLimit, card.currency)} (${util}% al corte)</span>
          <button class="badge badge-purple" style="border:none; cursor:pointer;" data-points-card="${this.escapeHTML(card.id)}">
            ⭐ ${card.pointsBalance.toLocaleString('es-CR', { maximumFractionDigits: 2 })} ${this.escapeHTML(card.pointsName)}
            ${card.rewardMode === 'percent'
              ? ` (${card.rewardPercent}%)`
              : (card.pointValue !== 1 ? ` ≈ ${this.formatMoney(card.getPointsCashValue(), card.currency)}` : '')}
          </button>
        </div>

        ${linkedPlans.length ? `
          <div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border); font-size:0.76rem;">
            <div class="item-sub" style="margin-bottom:4px; font-weight:600;">
              Planes en cuotas cargados a esta tarjeta (${linkedPlans.length}):
            </div>
            ${linkedPlans.map((p) => `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:4px;">
                <span>${p instanceof LoanPlan ? '🏛️' : '🛍️'} ${this.escapeHTML(p.name)} (${p.monthsPaid}/${p.monthsTotal} · ${this.formatMoney(p.getMonthlyPayment(), p.currency)}/mes)</span>
                <button type="button" class="btn btn-sm btn-secondary" data-charge-plan="${this.escapeHTML(p.id)}">+ Cuota</button>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  /** @override */
  bindEvents(container) {
    container.querySelector('#addBankBtn')?.addEventListener('click', () => {
      this.app.modals.openAccountModal(null, 'bank');
    });
    container.querySelector('#addAssocBtn')?.addEventListener('click', () => {
      this.app.modals.openAccountModal(null, 'association');
    });
    container.querySelector('#addCardBtn')?.addEventListener('click', () => {
      this.app.modals.openAccountModal(null, 'credit_card');
    });

    container.querySelectorAll('[data-points-card]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.app.modals.openPointsModal(btn.dataset.pointsCard);
      });
    });

    container.querySelectorAll('[data-interest-acc]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.app.modals.openAssociationInterestModal(btn.dataset.interestAcc);
      });
    });

    container.querySelectorAll('[data-edit-cutoff]').forEach((box) => {
      box.addEventListener('click', (e) => {
        e.stopPropagation();
        this.app.modals.openEditCutOffModal(box.dataset.editCutoff);
      });
    });

    container.querySelectorAll('[data-charge-plan]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.app.modals.openPayPlanModal(btn.dataset.chargePlan);
      });
    });

    container.querySelectorAll('[data-account-id]').forEach((el) => {
      el.addEventListener('click', () => this.app.modals.openAccountModal(el.dataset.accountId));
    });
  }
}
