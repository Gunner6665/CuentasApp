/**
 * Administrador de hojas modales móviles (Bottom Sheets).
 * Gestiona formularios de Movimientos, Cuentas/Asociación/Tarjetas, Tasa Cero/Préstamos,
 * Simulador de Pagos Anticipados, Puntos, Categorías y PIN.
 */
class ModalManager {
  /**
   * @param {FinanceApp} app
   */
  constructor(app) {
    this.app = app;
    this.backdrop = document.getElementById('modalBackdrop');
    this.titleEl = document.getElementById('modalTitle');
    this.bodyEl = document.getElementById('modalBody');
    this.closeBtn = document.getElementById('modalCloseBtn');

    this.closeBtn.addEventListener('click', () => this.close());
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
  }

  open(title, html) {
    this.titleEl.textContent = title;
    this.bodyEl.innerHTML = html;
    this.backdrop.classList.remove('hidden');

    this.bodyEl.querySelectorAll('[data-calc-for]').forEach((btn) => {
      btn.addEventListener('click', () => this.openCalculatorFor(btn.dataset.calcFor));
    });
  }

  /**
   * Evalúa de forma segura una expresión aritmética (+, -, *, /) sin usar eval().
   * @param {string} expr
   * @returns {number|null}
   */
  static evaluateExpression(expr) {
    const clean = String(expr || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
    if (!clean || !/^[0-9+\-*/.]+$/.test(clean)) return null;

    const tokens = clean.match(/\d+(?:\.\d+)?|\.\d+|[+\-*/]/g);
    if (!tokens || tokens.length === 0) return null;

    // Primer paso: multiplicación y división
    const values = [];
    const ops = [];
    let expectNumber = true;
    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (expectNumber) {
        if (tok === '-' && i + 1 < tokens.length && !isNaN(Number(tokens[i + 1]))) {
          values.push(-Number(tokens[i + 1]));
          i += 1;
          expectNumber = false;
        } else if (!isNaN(Number(tok))) {
          values.push(Number(tok));
          expectNumber = false;
        } else {
          return null;
        }
      } else if ('+-*/'.includes(tok)) {
        ops.push(tok);
        expectNumber = true;
      } else {
        return null;
      }
    }
    if (expectNumber) return null;

    const reducedVals = [values[0]];
    const reducedOps = [];
    for (let i = 0; i < ops.length; i += 1) {
      const op = ops[i];
      const nextVal = values[i + 1];
      if (op === '*' || op === '/') {
        const prev = reducedVals.pop();
        if (op === '/' && nextVal === 0) return null;
        reducedVals.push(op === '*' ? prev * nextVal : prev / nextVal);
      } else {
        reducedOps.push(op);
        reducedVals.push(nextVal);
      }
    }

    let result = reducedVals[0];
    for (let i = 0; i < reducedOps.length; i += 1) {
      result = reducedOps[i] === '+' ? result + reducedVals[i + 1] : result - reducedVals[i + 1];
    }
    return Number.isFinite(result) ? Math.round(result * 100) / 100 : null;
  }

  /** Abre la calculadora emergente vinculada a un input numérico */
  openCalculatorFor(inputId) {
    const targetInput = this.bodyEl.querySelector(`#${inputId}`);
    if (!targetInput) return;

    const overlay = document.getElementById('calcOverlay');
    const displayEl = document.getElementById('calcDisplay');
    const closeBtn = document.getElementById('calcCloseBtn');
    const useBtn = document.getElementById('calcUseBtn');
    const keypad = document.getElementById('calcKeypad');

    let expr = targetInput.value && Number(targetInput.value) !== 0 ? String(targetInput.value) : '';
    const renderDisplay = () => {
      displayEl.textContent = expr || '0';
    };
    renderDisplay();
    overlay.classList.remove('hidden');

    const cleanup = () => {
      overlay.classList.add('hidden');
      keypad.removeEventListener('click', onKeyClick);
      closeBtn.removeEventListener('click', cleanup);
      useBtn.removeEventListener('click', onUse);
    };

    const onKeyClick = (e) => {
      const btn = e.target.closest('[data-key]');
      if (!btn) return;
      const key = btn.dataset.key;
      if (key === 'C') {
        expr = '';
      } else if (key === 'BACK') {
        expr = expr.slice(0, -1);
      } else if (key === '=') {
        const res = ModalManager.evaluateExpression(expr);
        if (res !== null) expr = String(res);
      } else {
        expr += key;
      }
      renderDisplay();
    };

    const onUse = () => {
      const res = ModalManager.evaluateExpression(expr);
      if (res === null || res < 0) {
        this.app.showToast('Expresión inválida o negativa.');
        return;
      }
      targetInput.value = String(res);
      targetInput.dispatchEvent(new Event('input', { bubbles: true }));
      cleanup();
    };

    keypad.addEventListener('click', onKeyClick);
    closeBtn.addEventListener('click', cleanup);
    useBtn.addEventListener('click', onUse);
  }

  close() {
    this.backdrop.classList.add('hidden');
    this.bodyEl.innerHTML = '';
  }

  /** Modal para crear o editar un movimiento */
  openTransactionModal(txId = null) {
    if (this.app.accounts.length === 0) {
      this.app.showToast('Primero crea al menos una cuenta o tarjeta.');
      this.openAccountModal(null, 'bank');
      return;
    }

    const existing = txId ? this.app.transactions.find((t) => t.id === txId) : null;
    const type = existing ? existing.type : 'expense';
    const today = new Date().toISOString().slice(0, 10);

    const accountOptions = this.app.accounts.map((a) => `
      <option value="${a.id}" ${existing?.accountId === a.id ? 'selected' : ''}>
        ${a.icon} ${this.app.escape(a.name)} (${a.currency})
      </option>
    `).join('');

    const buildCategoryOptions = (txType, selectedId) => {
      const targetType = txType === 'income' ? 'income' : 'expense';
      return this.app.categories
        .filter((c) => c.type === targetType)
        .map((c) => `<option value="${c.id}" ${selectedId === c.id ? 'selected' : ''}>${c.icon} ${this.app.escape(c.name)}</option>`)
        .join('');
    };

    this.open(existing ? 'Editar Movimiento' : 'Nuevo Movimiento', `
      <form id="txForm">
        <div class="chips-row" style="margin-bottom:12px;">
          <button type="button" class="chip ${type === 'expense' ? 'active' : ''}" data-tx-type="expense">Gasto</button>
          <button type="button" class="chip ${type === 'income' ? 'active' : ''}" data-tx-type="income">Ingreso</button>
          <button type="button" class="chip ${type === 'transfer' ? 'active' : ''}" data-tx-type="transfer">Transferencia / Pago</button>
        </div>
        <input type="hidden" id="txTypeInput" value="${type}" />

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Monto</label>
            <div class="input-calc-wrap">
              <input type="number" step="any" min="0.01" required inputmode="decimal"
                id="txAmountInput" class="form-control" value="${existing ? existing.amount : ''}" placeholder="0.00" />
              <button type="button" class="calc-trigger-btn" data-calc-for="txAmountInput" title="Abrir calculadora">🧮</button>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Fecha</label>
            <input type="date" required id="txDateInput" class="form-control" value="${existing ? existing.date : today}" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" id="txAccountLabel">${type === 'transfer' ? 'Cuenta origen' : 'Cuenta / Tarjeta'}</label>
          <select id="txAccountInput" class="form-control" required>${accountOptions}</select>
        </div>

        <div class="form-group ${type === 'transfer' ? '' : 'hidden'}" id="txTargetGroup">
          <label class="form-label">Cuenta destino (ej. Tarjeta o Asociación)</label>
          <select id="txTargetAccountInput" class="form-control">
            ${this.app.accounts.map((a) => `
              <option value="${a.id}" ${existing?.targetAccountId === a.id ? 'selected' : ''}>
                ${a.icon} ${this.app.escape(a.name)} (${a.currency})
              </option>
            `).join('')}
          </select>
        </div>

        <div class="form-group ${type === 'transfer' ? 'hidden' : ''}" id="txCategoryGroup">
          <label class="form-label">Cuenta de gastos / Categoría</label>
          <select id="txCategoryInput" class="form-control">${buildCategoryOptions(type, existing?.categoryId)}</select>
        </div>

        <div class="form-group">
          <label class="form-label">Descripción</label>
          <input type="text" id="txDescInput" class="form-control"
            value="${this.app.escape(existing?.description || '')}" placeholder="Ej. Supermercado, Salario, Aporte..." />
        </div>

        <div class="btn-row">
          <button type="submit" class="btn btn-primary" style="flex:1;">Guardar</button>
          ${existing ? '<button type="button" class="btn btn-danger" id="deleteTxBtn">Eliminar</button>' : ''}
        </div>
      </form>
    `);

    this.bodyEl.querySelectorAll('[data-tx-type]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const nextType = chip.dataset.txType;
        this.bodyEl.querySelector('#txTypeInput').value = nextType;
        this.bodyEl.querySelectorAll('[data-tx-type]').forEach((c) => c.classList.toggle('active', c === chip));

        const isTransfer = nextType === 'transfer';
        this.bodyEl.querySelector('#txTargetGroup').classList.toggle('hidden', !isTransfer);
        this.bodyEl.querySelector('#txCategoryGroup').classList.toggle('hidden', isTransfer);
        this.bodyEl.querySelector('#txAccountLabel').textContent = isTransfer ? 'Cuenta origen' : 'Cuenta / Tarjeta';
        if (!isTransfer) {
          this.bodyEl.querySelector('#txCategoryInput').innerHTML = buildCategoryOptions(nextType, '');
        }
      });
    });

    this.bodyEl.querySelector('#txForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const txType = this.bodyEl.querySelector('#txTypeInput').value;
      const accountId = this.bodyEl.querySelector('#txAccountInput').value;
      const targetAccountId = this.bodyEl.querySelector('#txTargetAccountInput').value;

      if (txType === 'transfer' && accountId === targetAccountId) {
        this.app.showToast('La cuenta origen y destino deben ser distintas.');
        return;
      }

      await this.app.saveTransaction({
        id: existing?.id,
        type: txType,
        amount: parseFloat(this.bodyEl.querySelector('#txAmountInput').value),
        date: this.bodyEl.querySelector('#txDateInput').value,
        accountId,
        targetAccountId: txType === 'transfer' ? targetAccountId : '',
        categoryId: txType === 'transfer' ? '' : this.bodyEl.querySelector('#txCategoryInput').value,
        description: this.bodyEl.querySelector('#txDescInput').value
      });
      this.close();
    });

    this.bodyEl.querySelector('#deleteTxBtn')?.addEventListener('click', async () => {
      if (await this.app.deleteTransaction(existing.id)) {
        this.close();
      }
    });
  }

  /** Modal para crear/editar Cuenta Bancaria, Asociación Solidarista o Tarjeta de Crédito */
  openAccountModal(accountId = null, defaultKind = 'bank') {
    const existing = accountId ? this.app.getAccountById(accountId) : null;
    const kind = existing ? existing.kind : defaultKind;
    const defaultCurrency = existing ? existing.currency : (this.app.settings.currency || 'CRC');

    const titles = {
      bank: existing ? 'Editar Cuenta' : 'Nueva Cuenta Bancaria / Efectivo',
      association: existing ? 'Editar Cuenta de Asociación' : 'Nueva Cuenta de Asociación',
      credit_card: existing ? 'Editar Tarjeta de Crédito' : 'Nueva Tarjeta de Crédito'
    };

    this.open(titles[kind] || 'Cuenta', `
      <form id="accountForm">
        ${!existing ? `
          <div class="chips-row" style="margin-bottom:12px;">
            <button type="button" class="chip ${kind === 'bank' ? 'active' : ''}" data-acc-kind="bank">🏦 Banco</button>
            <button type="button" class="chip ${kind === 'association' ? 'active' : ''}" data-acc-kind="association">🏛️ Asociación</button>
            <button type="button" class="chip ${kind === 'credit_card' ? 'active' : ''}" data-acc-kind="credit_card">💳 Tarjeta</button>
          </div>
        ` : ''}
        <input type="hidden" id="accKindInput" value="${kind}" />

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Nombre</label>
            <input type="text" required id="accNameInput" class="form-control"
              value="${this.app.escape(existing?.name || '')}" placeholder="Ej. BAC Colones / Ahorro Obrero" />
          </div>
          <div class="form-group">
            <label class="form-label">Moneda</label>
            <select id="accCurrencyInput" class="form-control">
              <option value="CRC" ${defaultCurrency === 'CRC' ? 'selected' : ''}>₡ Colones (CRC)</option>
              <option value="USD" ${defaultCurrency === 'USD' ? 'selected' : ''}>$ Dólares (USD)</option>
            </select>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Institución / Asociación</label>
            <input type="text" id="accInstInput" class="form-control"
              value="${this.app.escape(existing?.institution || '')}" placeholder="Ej. BCR, BAC, Asoc. Empleados" />
          </div>
          <div class="form-group">
            <label class="form-label">Últimos 4 dígitos</label>
            <input type="text" maxlength="4" inputmode="numeric" id="accFourInput" class="form-control"
              value="${this.app.escape(existing?.lastFour || '')}" placeholder="Opcional" />
          </div>
        </div>

        <div id="bankOnlyFields" class="${kind === 'bank' ? '' : 'hidden'}">
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Tipo</label>
              <select id="accSubtypeInput" class="form-control">
                <option value="checking" ${existing?.accountSubtype === 'checking' ? 'selected' : ''}>Cuenta Corriente / Débito</option>
                <option value="savings" ${existing?.accountSubtype === 'savings' ? 'selected' : ''}>Ahorros</option>
                <option value="cash" ${existing?.accountSubtype === 'cash' ? 'selected' : ''}>Efectivo</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Saldo actual</label>
              <div class="input-calc-wrap">
                <input type="number" step="any" inputmode="decimal" id="bankBalanceInput" class="form-control"
                  value="${existing && kind === 'bank' ? existing.balance : 0}" />
                <button type="button" class="calc-trigger-btn" data-calc-for="bankBalanceInput" title="Calculadora">🧮</button>
              </div>
            </div>
          </div>
        </div>

        <div id="assocOnlyFields" class="${kind === 'association' ? '' : 'hidden'}">
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Tipo de cuenta</label>
              <select id="assocSubInput" class="form-control">
                ${['Ahorro Obrero', 'Aporte Patronal', 'Ahorro Navideño', 'Ahorro Extraordinario', 'Certificado / Inversión'].map((t) => `
                  <option value="${t}" ${existing?.subAccountType === t ? 'selected' : ''}>${t}</option>
                `).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Capital actual</label>
              <div class="input-calc-wrap">
                <input type="number" step="any" min="0" inputmode="decimal" id="assocBalanceInput" class="form-control"
                  value="${existing && kind === 'association' ? existing.balance : 0}" />
                <button type="button" class="calc-trigger-btn" data-calc-for="assocBalanceInput" title="Calculadora">🧮</button>
              </div>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Interés / Rendimiento anual (%)</label>
              <input type="number" step="any" min="0" inputmode="decimal" id="assocRateInput" class="form-control"
                value="${existing && kind === 'association' ? existing.annualInterestRate : 6.5}" />
            </div>
            <div class="form-group">
              <label class="form-label">Aporte mensual</label>
              <input type="number" step="any" min="0" inputmode="decimal" id="assocMonthlyInput" class="form-control"
                value="${existing && kind === 'association' ? existing.monthlyContribution : 0}" />
            </div>
          </div>
        </div>

        <div id="cardOnlyFields" class="${kind === 'credit_card' ? '' : 'hidden'}">
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Límite de crédito</label>
              <input type="number" step="any" min="0" inputmode="decimal" id="cardLimitInput" class="form-control"
                value="${existing && kind === 'credit_card' ? existing.creditLimit : 500000}" />
            </div>
            <div class="form-group">
              <label class="form-label">Deuda actual</label>
              <div class="input-calc-wrap">
                <input type="number" step="any" min="0" inputmode="decimal" id="cardDebtInput" class="form-control"
                  value="${existing && kind === 'credit_card' ? existing.balance : 0}" />
                <button type="button" class="calc-trigger-btn" data-calc-for="cardDebtInput" title="Calculadora">🧮</button>
              </div>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Día de corte (1-31)</label>
              <input type="number" min="1" max="31" inputmode="numeric" id="cardCutInput" class="form-control"
                value="${existing && kind === 'credit_card' ? existing.cutOffDay : 15}" />
            </div>
            <div class="form-group">
              <label class="form-label">Día límite pago</label>
              <input type="number" min="1" max="31" inputmode="numeric" id="cardDueInput" class="form-control"
                value="${existing && kind === 'credit_card' ? existing.dueDay : 5}" />
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Programa de recompensa</label>
              <select id="cardRewardModeInput" class="form-control">
                <option value="points" ${existing?.rewardMode !== 'percent' ? 'selected' : ''}>Puntos por compra</option>
                <option value="percent" ${existing?.rewardMode === 'percent' ? 'selected' : ''}>Porcentaje / Cashback (%)</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Nombre (Puntos / Cashback)</label>
              <input type="text" id="cardPointsNameInput" class="form-control"
                value="${this.app.escape(existing && kind === 'credit_card' ? existing.pointsName : 'Puntos')}" />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Puntos / Cashback acumulado (permite decimales)</label>
            <input type="text" inputmode="decimal" id="cardPointsBalInput" class="form-control"
              value="${existing && kind === 'credit_card' ? existing.pointsBalance : 0}" placeholder="Ej. 30078.31" />
          </div>

          <div id="rewardPercentGroup" class="${existing?.rewardMode === 'percent' ? '' : 'hidden'}">
            <div class="form-group">
              <label class="form-label">Porcentaje que devuelve cada compra (%)</label>
              <input type="text" inputmode="decimal" id="cardRewardPercentInput" class="form-control"
                value="${existing && kind === 'credit_card' ? existing.rewardPercent : 5}" placeholder="Ej. 5 o 4" />
            </div>
          </div>

          <div id="rewardPointsGroup" class="${existing?.rewardMode === 'percent' ? 'hidden' : ''}">
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Puntos ganados</label>
                <input type="text" inputmode="decimal" id="cardPointsRateInput" class="form-control"
                  value="${existing && kind === 'credit_card' ? existing.pointsPerStep : 1}" placeholder="Ej. 1 o 0.05" />
              </div>
              <div class="form-group">
                <label class="form-label">Por cada monto gastado</label>
                <input type="text" inputmode="decimal" id="cardPointsStepInput" class="form-control"
                  value="${existing && kind === 'credit_card' ? existing.pointsStepAmount : (defaultCurrency === 'CRC' ? 100 : 10)}" placeholder="Ej. 100 o 1" />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Valor real de 1 punto (en moneda de tarjeta)</label>
              <input type="text" inputmode="decimal" id="cardPointValueInput" class="form-control"
                value="${existing && kind === 'credit_card' ? existing.pointValue : 0.5}" placeholder="Ej. 0.5 (si 20,000 pts = 10,000)" />
            </div>
          </div>

          <div class="item-sub" id="cardPointsPreview" style="margin-bottom:10px;"></div>
        </div>

        <div class="btn-row">
          <button type="submit" class="btn btn-primary" style="flex:1;">Guardar</button>
          ${existing ? '<button type="button" class="btn btn-danger" id="deleteAccBtn">Eliminar</button>' : ''}
        </div>
      </form>
    `);

    const syncSections = (selectedKind) => {
      this.bodyEl.querySelector('#bankOnlyFields').classList.toggle('hidden', selectedKind !== 'bank');
      this.bodyEl.querySelector('#assocOnlyFields').classList.toggle('hidden', selectedKind !== 'association');
      this.bodyEl.querySelector('#cardOnlyFields').classList.toggle('hidden', selectedKind !== 'credit_card');
    };

    this.bodyEl.querySelectorAll('[data-acc-kind]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const nextKind = chip.dataset.accKind;
        this.bodyEl.querySelector('#accKindInput').value = nextKind;
        this.bodyEl.querySelectorAll('[data-acc-kind]').forEach((c) => c.classList.toggle('active', c === chip));
        syncSections(nextKind);
      });
    });

    const parseDecimal = (val) => {
      const cleaned = String(val || '').replace(/,/g, '.').replace(/%/g, '').trim();
      const num = parseFloat(cleaned);
      return Number.isFinite(num) ? num : 0;
    };

    const syncRewardMode = () => {
      const mode = this.bodyEl.querySelector('#cardRewardModeInput').value;
      this.bodyEl.querySelector('#rewardPercentGroup').classList.toggle('hidden', mode !== 'percent');
      this.bodyEl.querySelector('#rewardPointsGroup').classList.toggle('hidden', mode === 'percent');

      const bal = parseDecimal(this.bodyEl.querySelector('#cardPointsBalInput').value);
      const pVal = parseDecimal(this.bodyEl.querySelector('#cardPointValueInput').value);
      const curr = this.bodyEl.querySelector('#accCurrencyInput').value;
      const realVal = mode === 'percent' ? bal : bal * pVal;
      const sym = curr === 'CRC' ? '₡' : '$';
      this.bodyEl.querySelector('#cardPointsPreview').textContent =
        `Equivalente real acumulado: ${sym}${realVal.toLocaleString('es-CR', { maximumFractionDigits: 2 })}`;
    };

    syncRewardMode();
    this.bodyEl.querySelector('#cardRewardModeInput').addEventListener('change', () => {
      const mode = this.bodyEl.querySelector('#cardRewardModeInput').value;
      const nameInput = this.bodyEl.querySelector('#cardPointsNameInput');
      if (mode === 'percent' && nameInput.value === 'Puntos') nameInput.value = 'Cashback';
      else if (mode === 'points' && nameInput.value === 'Cashback') nameInput.value = 'Puntos';
      syncRewardMode();
    });
    this.bodyEl.querySelector('#cardPointsBalInput').addEventListener('input', syncRewardMode);
    this.bodyEl.querySelector('#cardPointValueInput').addEventListener('input', syncRewardMode);
    this.bodyEl.querySelector('#accCurrencyInput').addEventListener('change', syncRewardMode);

    this.bodyEl.querySelector('#accountForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const selectedKind = this.bodyEl.querySelector('#accKindInput').value;
      const currency = this.bodyEl.querySelector('#accCurrencyInput').value;
      const basePayload = {
        id: existing?.id,
        kind: selectedKind,
        currency,
        name: this.bodyEl.querySelector('#accNameInput').value,
        institution: this.bodyEl.querySelector('#accInstInput').value,
        lastFour: this.bodyEl.querySelector('#accFourInput').value
      };

      if (selectedKind === 'credit_card') {
        const rewardMode = this.bodyEl.querySelector('#cardRewardModeInput').value;
        Object.assign(basePayload, {
          creditLimit: parseFloat(this.bodyEl.querySelector('#cardLimitInput').value) || 0,
          balance: parseFloat(this.bodyEl.querySelector('#cardDebtInput').value) || 0,
          cutOffDay: parseInt(this.bodyEl.querySelector('#cardCutInput').value, 10) || 15,
          dueDay: parseInt(this.bodyEl.querySelector('#cardDueInput').value, 10) || 5,
          rewardMode,
          rewardPercent: parseDecimal(this.bodyEl.querySelector('#cardRewardPercentInput').value),
          pointsName: this.bodyEl.querySelector('#cardPointsNameInput').value || (rewardMode === 'percent' ? 'Cashback' : 'Puntos'),
          pointsPerStep: parseDecimal(this.bodyEl.querySelector('#cardPointsRateInput').value),
          pointsStepAmount: Math.max(0.01, parseDecimal(this.bodyEl.querySelector('#cardPointsStepInput').value) || 1),
          pointValue: parseDecimal(this.bodyEl.querySelector('#cardPointValueInput').value),
          pointsBalance: parseDecimal(this.bodyEl.querySelector('#cardPointsBalInput').value),
          statementBalance: existing?.statementBalance ?? null,
          statementCutDate: existing?.statementCutDate || '',
          customNextCutDate: existing?.customNextCutDate || ''
        });
      } else if (selectedKind === 'association') {
        Object.assign(basePayload, {
          subAccountType: this.bodyEl.querySelector('#assocSubInput').value,
          balance: parseFloat(this.bodyEl.querySelector('#assocBalanceInput').value) || 0,
          annualInterestRate: parseFloat(this.bodyEl.querySelector('#assocRateInput').value) || 0,
          monthlyContribution: parseFloat(this.bodyEl.querySelector('#assocMonthlyInput').value) || 0
        });
      } else {
        Object.assign(basePayload, {
          accountSubtype: this.bodyEl.querySelector('#accSubtypeInput').value,
          balance: parseFloat(this.bodyEl.querySelector('#bankBalanceInput').value) || 0
        });
      }

      await this.app.saveAccount(basePayload);
      this.close();
    });

    this.bodyEl.querySelector('#deleteAccBtn')?.addEventListener('click', async () => {
      if (await this.app.deleteAccount(existing.id)) {
        this.close();
      }
    });
  }

  /** Modal para registrar intereses generados en la Asociación Solidarista */
  openAssociationInterestModal(accountId) {
    const acc = this.app.getAccountById(accountId);
    if (!(acc instanceof AssociationAccount)) return;
    const estMonthly = acc.getEstimatedMonthlyInterest().toFixed(acc.currency === 'CRC' ? 0 : 2);

    this.open('🏛️ Registrar Interés / Excedente', `
      <p class="item-sub" style="margin-top:0;">
        Cuenta: <strong>${this.app.escape(acc.name)}</strong> (${acc.annualInterestRate}% anual)<br/>
        Interés mensual estimado: <strong>${estMonthly} ${acc.currency}</strong>
      </p>
      <form id="assocInterestForm">
        <div class="form-group">
          <label class="form-label">Monto de interés ganado (${acc.currency})</label>
          <input type="number" step="0.01" min="0.01" required inputmode="decimal"
            id="interestAmountInput" class="form-control" value="${estMonthly}" />
        </div>
        <button type="submit" class="btn btn-success btn-block">Capitalizar interés en la cuenta</button>
      </form>
    `);

    this.bodyEl.querySelector('#assocInterestForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const amount = parseFloat(this.bodyEl.querySelector('#interestAmountInput').value) || 0;
      await this.app.capitalizeAssociationInterest(acc.id, amount);
      this.close();
    });
  }

  /** Modal para crear/editar Compras a Tasa Cero o Préstamos */
  openPlanModal(planId = null, defaultType = 'zero_rate') {
    const existing = planId ? this.app.plans.find((p) => p.id === planId) : null;
    const planType = existing ? existing.planType : defaultType;
    const isLoan = planType === 'loan';
    const currency = existing ? existing.currency : (this.app.settings.currency || 'CRC');

    this.open(existing ? 'Editar Plan / Préstamo' : (isLoan ? 'Nuevo Préstamo' : 'Nueva Compra a Tasa Cero'), `
      <form id="planForm">
        ${!existing ? `
          <div class="chips-row" style="margin-bottom:12px;">
            <button type="button" class="chip ${!isLoan ? 'active' : ''}" data-plan-kind="zero_rate">🛍️ Tasa Cero / Mensualidad</button>
            <button type="button" class="chip ${isLoan ? 'active' : ''}" data-plan-kind="loan">🏦 Préstamo</button>
          </div>
        ` : ''}
        <input type="hidden" id="planTypeInput" value="${planType}" />

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Descripción</label>
            <input type="text" required id="planNameInput" class="form-control"
              value="${this.app.escape(existing?.name || '')}" placeholder="Ej. Laptop Tasa Cero / Préstamo Auto" />
          </div>
          <div class="form-group">
            <label class="form-label">Moneda</label>
            <select id="planCurrencyInput" class="form-control">
              <option value="CRC" ${currency === 'CRC' ? 'selected' : ''}>₡ Colones</option>
              <option value="USD" ${currency === 'USD' ? 'selected' : ''}>$ Dólares</option>
            </select>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Monto total / Capital</label>
            <div class="input-calc-wrap">
              <input type="number" step="any" min="1" required inputmode="decimal" id="planTotalInput" class="form-control"
                value="${existing ? existing.totalAmount : ''}" placeholder="500000" />
              <button type="button" class="calc-trigger-btn" data-calc-for="planTotalInput" title="Calculadora">🧮</button>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Plazo total (meses)</label>
            <input type="number" min="1" max="480" required inputmode="numeric" id="planMonthsInput" class="form-control"
              value="${existing ? existing.monthsTotal : 12}" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Cuotas ya pagadas</label>
            <input type="number" min="0" inputmode="numeric" id="planPaidMonthsInput" class="form-control"
              value="${existing ? existing.monthsPaid : 0}" />
          </div>
          <div class="form-group ${isLoan ? '' : 'hidden'}" id="planRateGroup">
            <label class="form-label">Tasa de interés anual (%)</label>
            <input type="number" step="0.1" min="0" inputmode="decimal" id="planRateInput" class="form-control"
              value="${existing ? existing.annualInterestRate : 12}" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Tarjeta o Cuenta ligada (donde se carga la cuota)</label>
          <select id="planLinkedAccountInput" class="form-control">
            <option value="">Sin cuenta ligada / Externa</option>
            ${this.app.accounts
              .slice()
              .sort((a, b) => (a instanceof CreditCardAccount ? -1 : 1) - (b instanceof CreditCardAccount ? -1 : 1))
              .map((a) => `
                <option value="${a.id}" ${existing?.linkedAccountId === a.id ? 'selected' : ''}>
                  ${a.icon} ${this.app.escape(a.name)} (${a.currency})
                </option>
              `).join('')}
          </select>
          <div class="item-sub" style="margin-top:4px;">
            Ej. Liga una compra Tasa Cero o préstamo a tu tarjeta para cargar cada cuota antes del corte.
          </div>
        </div>

        <div class="btn-row">
          <button type="submit" class="btn btn-primary" style="flex:1;">Guardar</button>
          ${existing ? '<button type="button" class="btn btn-danger" id="deletePlanBtn">Eliminar</button>' : ''}
        </div>
      </form>
    `);

    this.bodyEl.querySelectorAll('[data-plan-kind]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const nextType = chip.dataset.planKind;
        this.bodyEl.querySelector('#planTypeInput').value = nextType;
        this.bodyEl.querySelectorAll('[data-plan-kind]').forEach((c) => c.classList.toggle('active', c === chip));
        this.bodyEl.querySelector('#planRateGroup').classList.toggle('hidden', nextType !== 'loan');
      });
    });

    this.bodyEl.querySelector('#planForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const chosenType = this.bodyEl.querySelector('#planTypeInput').value;
      await this.app.savePlan({
        id: existing?.id,
        planType: chosenType,
        name: this.bodyEl.querySelector('#planNameInput').value,
        currency: this.bodyEl.querySelector('#planCurrencyInput').value,
        totalAmount: parseFloat(this.bodyEl.querySelector('#planTotalInput').value) || 0,
        monthsTotal: parseInt(this.bodyEl.querySelector('#planMonthsInput').value, 10) || 12,
        monthsPaid: parseInt(this.bodyEl.querySelector('#planPaidMonthsInput').value, 10) || 0,
        linkedAccountId: this.bodyEl.querySelector('#planLinkedAccountInput').value,
        extraPaidPrincipal: existing?.extraPaidPrincipal || 0,
        annualInterestRate: chosenType === 'loan' ? (parseFloat(this.bodyEl.querySelector('#planRateInput').value) || 0) : 0
      });
      this.close();
    });

    this.bodyEl.querySelector('#deletePlanBtn')?.addEventListener('click', async () => {
      if (await this.app.deletePlan(existing.id)) {
        this.close();
      }
    });
  }

  /** Modal para registrar el pago o cargo mensual de una cuota en tarjeta o cuenta */
  openPayPlanModal(planId) {
    const plan = this.app.plans.find((p) => p.id === planId);
    if (!plan) return;
    const quota = plan.getMonthlyPayment();
    const linkedAcc = plan.linkedAccountId ? this.app.getAccountById(plan.linkedAccountId) : null;
    const isCardLinked = linkedAcc instanceof CreditCardAccount;
    const today = new Date().toISOString().slice(0, 10);

    this.open(`${isCardLinked ? '💳 Cargar cuota' : 'Pagar cuota'} · ${plan.name}`, `
      <form id="payPlanForm">
        <p class="item-sub" style="margin-top:0;">
          Cuota #${plan.monthsPaid + 1} de ${plan.monthsTotal} · Monto: <strong>${this.app.views.plans.formatMoney(quota, plan.currency)}</strong>
          ${isCardLinked ? `<br/>Se sumará como compra del mes en <strong>${this.app.escape(linkedAcc.name)}</strong> antes del corte.` : ''}
        </p>
        <div class="form-group">
          <label class="form-label">${isCardLinked ? 'Tarjeta / Cuenta donde se carga' : 'Cuenta con la que pagas'}</label>
          <select id="payPlanAccInput" class="form-control">
            <option value="">Solo marcar cuota pagada (sin mover saldo)</option>
            ${this.app.accounts.map((a) => `
              <option value="${a.id}" ${plan.linkedAccountId === a.id ? 'selected' : ''}>
                ${a.icon} ${this.app.escape(a.name)} (${a.currency})
              </option>
            `).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Fecha del cargo / pago</label>
          <input type="date" id="payPlanDateInput" class="form-control" value="${today}" required />
        </div>
        <button type="submit" class="btn btn-success btn-block">
          ${isCardLinked ? '💳 Cargar cuota a la tarjeta' : '✓ Registrar pago de cuota'}
        </button>
      </form>
    `);

    this.bodyEl.querySelector('#payPlanForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const accId = this.bodyEl.querySelector('#payPlanAccInput').value;
      const payDate = this.bodyEl.querySelector('#payPlanDateInput').value;
      await this.app.payPlanInstallment(plan.id, accId, payDate);
      this.close();
    });
  }

  /** Calculadora interactiva de Pagos Anticipados (abonos extraordinarios al capital) */
  openPrepaymentModal(planId) {
    const plan = this.app.plans.find((p) => p.id === planId);
    if (!plan) return;
    const fmt = (v) => this.app.views.plans.formatMoney(v, plan.currency);
    const today = new Date().toISOString().slice(0, 10);
    const defaultSourceId = plan.linkedAccountId ||
      this.app.accounts.find((a) => a instanceof BankAccount)?.id ||
      this.app.accounts[0]?.id || '';

    this.open(`🧮 Simulador de Pago Anticipado`, `
      <div class="advice-card tip" style="margin-bottom:12px;">
        <div class="advice-title">${this.app.escape(plan.name)}</div>
        <div class="advice-detail">
          Saldo pendiente actual: <strong>${fmt(plan.getRemainingBalance())}</strong> ·
          Cuota normal: <strong>${fmt(plan.getMonthlyPayment())}/mes</strong>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Abono único hoy</label>
          <div class="input-calc-wrap">
            <input type="number" min="0" step="any" inputmode="decimal" id="simOneTimeInput" class="form-control" value="0" />
            <button type="button" class="calc-trigger-btn" data-calc-for="simOneTimeInput" title="Calculadora">🧮</button>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Extra cada mes</label>
          <input type="number" min="0" step="any" inputmode="decimal" id="simMonthlyExtraInput" class="form-control" value="0" />
        </div>
      </div>

      <div id="simResultsBox" class="card" style="background:var(--surface-alt); margin-bottom:12px;"></div>

      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Cuenta de donde sale el dinero</label>
          <select id="simSourceAccountInput" class="form-control">
            ${this.app.accounts.map((a) => `
              <option value="${a.id}" ${a.id === defaultSourceId ? 'selected' : ''}>
                ${a.icon} ${this.app.escape(a.name)} (${a.currency})
              </option>
            `).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Fecha del pago</label>
          <input type="date" id="simDateInput" class="form-control" value="${today}" />
        </div>
      </div>

      <button type="button" class="btn btn-primary btn-block" id="applyExtraPrincipalBtn">
        Aplicar "Abono único hoy" y descontar de la cuenta
      </button>
    `);

    const updateSim = () => {
      const oneTime = parseFloat(this.bodyEl.querySelector('#simOneTimeInput').value) || 0;
      const monthly = parseFloat(this.bodyEl.querySelector('#simMonthlyExtraInput').value) || 0;
      const res = plan.simulatePrepayment(oneTime, monthly);

      this.bodyEl.querySelector('#simResultsBox').innerHTML = `
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; font-size:0.84rem;">
          <div>
            <span class="item-sub">Meses restantes</span><br/>
            <strong>${res.newMonthsRemaining} meses</strong>
          </div>
          <div>
            <span class="item-sub">Tiempo ahorrado</span><br/>
            <strong class="amount-income">${res.monthsSaved} meses menos</strong>
          </div>
          <div>
            <span class="item-sub">Interés proyectado sin abono</span><br/>
            <strong>${fmt(res.currentInterestPending)}</strong>
          </div>
          <div>
            <span class="item-sub">Intereses ahorrados</span><br/>
            <strong class="amount-income">${fmt(res.interestSaved)}</strong>
          </div>
        </div>
      `;
    };

    updateSim();
    this.bodyEl.querySelector('#simOneTimeInput').addEventListener('input', updateSim);
    this.bodyEl.querySelector('#simMonthlyExtraInput').addEventListener('input', updateSim);

    this.bodyEl.querySelector('#applyExtraPrincipalBtn').addEventListener('click', async () => {
      const oneTime = parseFloat(this.bodyEl.querySelector('#simOneTimeInput').value) || 0;
      const sourceAccId = this.bodyEl.querySelector('#simSourceAccountInput').value;
      const payDate = this.bodyEl.querySelector('#simDateInput').value;
      if (oneTime <= 0) {
        this.app.showToast('Ingresa un monto mayor a 0 en "Abono único hoy".');
        return;
      }
      if (!sourceAccId) {
        this.app.showToast('Selecciona la cuenta de donde sale el dinero.');
        return;
      }
      await this.app.applyExtraPrincipalToPlan(plan.id, oneTime, sourceAccId, payDate);
      this.close();
    });
  }

  /** Modal para editar manualmente el monto y fechas del corte de una tarjeta */
  openEditCutOffModal(cardId) {
    const card = this.app.getAccountById(cardId);
    if (!(card instanceof CreditCardAccount)) return;
    const billing = card.getBillingSummary(this.app.transactions);

    this.open(`✏️ Corte · ${card.name}`, `
      <form id="cutOffForm">
        <p class="item-sub" style="margin-top:0;">
          Ajusta el monto a pagar o la fecha si tu banco cambió el corte. Las compras posteriores a la fecha del corte se acumulan para el siguiente corte.
        </p>

        <div class="form-group">
          <label class="form-label">Monto a pagar en este corte (${card.currency})</label>
          <div class="input-calc-wrap">
            <input type="number" step="any" min="0" required inputmode="decimal" id="cutBalanceInput" class="form-control"
              value="${billing.toPayAtCutOff}" />
            <button type="button" class="calc-trigger-btn" data-calc-for="cutBalanceInput" title="Calculadora">🧮</button>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Fecha de este corte</label>
            <input type="date" required id="cutLastDateInput" class="form-control" value="${billing.lastCutDate}" />
          </div>
          <div class="form-group">
            <label class="form-label">Fecha próximo corte</label>
            <input type="date" required id="cutNextDateInput" class="form-control" value="${billing.nextCutDate}" />
          </div>
        </div>

        <div class="form-group" style="display:flex; align-items:center; gap:8px;">
          <input type="checkbox" id="cutSyncDebtCheck" style="width:18px; height:18px;" />
          <label for="cutSyncDebtCheck" style="font-size:0.82rem; cursor:pointer;">
            Ajustar también la deuda total (marcar solo si el banco sumó intereses o cargos no registrados; si solo separas el corte, déjalo desmarcado)
          </label>
        </div>

        <div class="btn-row">
          <button type="submit" class="btn btn-primary" style="flex:1;">Guardar corte</button>
          <button type="button" class="btn btn-secondary" id="cutAutoResetBtn">Automático</button>
        </div>
      </form>
    `);

    this.bodyEl.querySelector('#cutOffForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.app.saveCardCutOff(card.id, {
        statementBalance: parseFloat(this.bodyEl.querySelector('#cutBalanceInput').value) || 0,
        statementCutDate: this.bodyEl.querySelector('#cutLastDateInput').value,
        customNextCutDate: this.bodyEl.querySelector('#cutNextDateInput').value,
        syncTotalDebt: this.bodyEl.querySelector('#cutSyncDebtCheck').checked
      });
      this.close();
    });

    this.bodyEl.querySelector('#cutAutoResetBtn').addEventListener('click', async () => {
      await this.app.saveCardCutOff(card.id, { resetAuto: true });
      this.close();
    });
  }

  /** Modal rápido para canjear o ajustar puntos de tarjeta */
  openPointsModal(cardId) {
    const card = this.app.getAccountById(cardId);
    if (!(card instanceof CreditCardAccount)) return;

    const cashVal = card.getPointsCashValue();
    const fmtPts = card.pointsBalance.toLocaleString('es-CR', { maximumFractionDigits: 2 });
    const fmtCash = this.app.views.accounts.formatMoney(cashVal, card.currency);

    this.open(`⭐ Control de ${card.pointsName}`, `
      <p class="item-sub" style="margin-top:0;">
        Tarjeta: <strong>${this.app.escape(card.name)}</strong><br/>
        Saldo actual: <strong>${fmtPts} ${this.app.escape(card.pointsName)}</strong> (valor real: <strong>${fmtCash}</strong>)
      </p>
      <form id="pointsForm">
        <div class="form-group">
          <label class="form-label">Operación</label>
          <select id="pointsOp" class="form-control">
            <option value="redeem">Canjear / Restar</option>
            <option value="add">Bonificar / Sumar</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Cantidad (permite decimales)</label>
          <input type="number" step="any" min="0.01" required inputmode="decimal" lang="en" id="pointsAmount" class="form-control" placeholder="500.50" />
        </div>
        <button type="submit" class="btn btn-primary btn-block">Aplicar ajuste</button>
      </form>
    `);

    this.bodyEl.querySelector('#pointsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const op = this.bodyEl.querySelector('#pointsOp').value;
      const qty = parseFloat(this.bodyEl.querySelector('#pointsAmount').value) || 0;
      await this.app.adjustCardPoints(card.id, op === 'redeem' ? -qty : qty);
      this.close();
    });
  }

  /** Modal para administrar Cuentas de Gastos e Ingresos */
  openCategoriesModal() {
    const listHtml = this.app.categories.map((c) => `
      <div class="list-item" data-cat-edit="${c.id}">
        <div class="item-left">
          <div class="item-avatar">${c.icon}</div>
          <div class="item-info">
            <div class="item-title">${this.app.escape(c.name)}</div>
            <div class="item-sub">
              ${c.type === 'income' ? 'Ingreso' : 'Cuenta de Gastos'}
              ${c.monthlyBudget > 0 ? ` · Límite: ${this.app.views.dashboard.formatMoney(c.monthlyBudget)}` : ''}
            </div>
          </div>
        </div>
        <button class="section-action" data-cat-del="${c.id}" type="button">🗑️</button>
      </div>
    `).join('');

    this.open('Cuentas de Gastos e Ingresos', `
      <form id="catForm" style="margin-bottom:14px; padding-bottom:12px; border-bottom:1px solid var(--border);">
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Nombre</label>
            <input type="text" required id="catNameInput" class="form-control" placeholder="Ej. Gasolina" />
          </div>
          <div class="form-group">
            <label class="form-label">Tipo</label>
            <select id="catTypeInput" class="form-control">
              <option value="expense">Gasto</option>
              <option value="income">Ingreso</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Ícono (Emoji)</label>
            <input type="text" id="catIconInput" class="form-control" value="🧾" maxlength="4" />
          </div>
          <div class="form-group">
            <label class="form-label">Límite mensual</label>
            <input type="number" min="0" step="1" inputmode="decimal" id="catBudgetInput" class="form-control" value="0" />
          </div>
        </div>
        <button type="submit" class="btn btn-primary btn-block">+ Agregar Cuenta de Gastos</button>
      </form>
      <div class="list-stack">${listHtml}</div>
    `);

    this.bodyEl.querySelector('#catForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.app.saveCategory({
        name: this.bodyEl.querySelector('#catNameInput').value,
        type: this.bodyEl.querySelector('#catTypeInput').value,
        icon: this.bodyEl.querySelector('#catIconInput').value || '🧾',
        monthlyBudget: parseFloat(this.bodyEl.querySelector('#catBudgetInput').value) || 0
      });
      this.openCategoriesModal();
    });

    this.bodyEl.querySelectorAll('[data-cat-del]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await this.app.deleteCategory(btn.dataset.catDel);
        this.openCategoriesModal();
      });
    });

    this.bodyEl.querySelectorAll('[data-cat-edit]').forEach((row) => {
      row.addEventListener('click', async () => {
        const cat = this.app.getCategoryById(row.dataset.catEdit);
        if (!cat || cat.type !== 'expense') return;
        const input = prompt(`Nuevo límite mensual para "${cat.name}" (0 = sin límite):`, String(cat.monthlyBudget));
        if (input === null) return;
        await this.app.saveCategory({ ...cat.toJSON(), monthlyBudget: Math.max(0, parseFloat(input) || 0) });
        this.openCategoriesModal();
      });
    });
  }

  /** Modal para configurar PIN */
  openPinSetupModal() {
    this.open('Configurar PIN de Seguridad', `
      <form id="pinSetupForm">
        <div class="form-group">
          <label class="form-label">Nuevo PIN numérico (4 a 8 dígitos)</label>
          <input type="password" inputmode="numeric" minlength="4" maxlength="8" required
            id="newPinInput" class="form-control" placeholder="Ej. 1234" />
        </div>
        <button type="submit" class="btn btn-primary btn-block">Guardar PIN</button>
      </form>
    `);

    this.bodyEl.querySelector('#pinSetupForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pin = this.bodyEl.querySelector('#newPinInput').value.trim();
      if (!/^\d{4,8}$/.test(pin)) {
        this.app.showToast('El PIN debe tener entre 4 y 8 números.');
        return;
      }
      await this.app.setPin(pin);
      this.close();
    });
  }
}
