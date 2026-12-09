/**
 * Clase base para movimientos financieros.
 * Encapsula la lógica común y delega el comportamiento específico a cada subtipo.
 */
class Transaction extends BaseEntity {
  /**
   * @param {Object} data
   */
  constructor(data = {}) {
    super(data);
    this.type = data.type || 'expense'; // 'expense' | 'income' | 'transfer'
    this.amount = Math.abs(Number(data.amount) || 0);
    this.currency = data.currency === 'USD' ? 'USD' : (data.currency === 'CRC' ? 'CRC' : '');
    this.date = data.date || new Date().toISOString().slice(0, 10);
    this.accountId = data.accountId || '';
    this.categoryId = data.categoryId || '';
    this.description = (data.description || '').trim();
    this.notes = (data.notes || '').trim();
    this.pointsEarned = Number(data.pointsEarned) || 0;
  }

  /** @returns {string} */
  getTypeLabel() {
    return 'Movimiento';
  }

  /** @returns {string} Clase CSS semántica para el monto */
  getAmountCssClass() {
    return 'amount-neutral';
  }

  /** @returns {number} Impacto neto en flujo de caja */
  getCashflowDelta() {
    return 0;
  }

  /**
   * Aplica este movimiento sobre el mapa de cuentas en memoria.
   * Devuelve las cuentas modificadas para persistirlas.
   * @param {Map<string, Account>} accountsMap
   * @returns {Account[]}
   */
  applyToAccounts(accountsMap) {
    return [];
  }

  /**
   * Revierte este movimiento (para edición o eliminación).
   * @param {Map<string, Account>} accountsMap
   * @returns {Account[]}
   */
  revertFromAccounts(accountsMap) {
    return [];
  }

  /**
   * Reconstruye la subclase correspondiente desde datos planos.
   * @param {Object} data
   * @returns {Transaction}
   */
  static fromJSON(data) {
    if (!data) return null;
    switch (data.type) {
      case 'income':
        return new IncomeTransaction(data);
      case 'transfer':
        return new TransferTransaction(data);
      default:
        return new ExpenseTransaction(data);
    }
  }
}

/**
 * Movimiento de gasto. Descuenta saldo o aumenta deuda y acumula puntos en tarjetas.
 */
class ExpenseTransaction extends Transaction {
  constructor(data = {}) {
    super({ ...data, type: 'expense' });
  }

  /** @override */
  getTypeLabel() {
    return 'Gasto';
  }

  /** @override */
  getAmountCssClass() {
    return 'amount-expense';
  }

  /** @override */
  getCashflowDelta() {
    return -this.amount;
  }

  /** @override */
  applyToAccounts(accountsMap) {
    const account = accountsMap.get(this.accountId);
    if (!account) return [];
    this.currency = account.currency;
    account.applyFlow(this.amount, 'expense');
    if (account instanceof CreditCardAccount) {
      this.pointsEarned = account.earnPointsFromSpend(this.amount);
    }
    return [account];
  }

  /** @override */
  revertFromAccounts(accountsMap) {
    const account = accountsMap.get(this.accountId);
    if (!account) return [];
    account.applyFlow(this.amount, 'income');
    if (account instanceof CreditCardAccount && this.pointsEarned > 0) {
      account.adjustPoints(-this.pointsEarned);
    }
    return [account];
  }
}

/**
 * Movimiento de ingreso o abono recibido.
 */
class IncomeTransaction extends Transaction {
  constructor(data = {}) {
    super({ ...data, type: 'income' });
  }

  /** @override */
  getTypeLabel() {
    return 'Ingreso';
  }

  /** @override */
  getAmountCssClass() {
    return 'amount-income';
  }

  /** @override */
  getCashflowDelta() {
    return this.amount;
  }

  /** @override */
  applyToAccounts(accountsMap) {
    const account = accountsMap.get(this.accountId);
    if (!account) return [];
    this.currency = account.currency;
    account.applyFlow(this.amount, 'income');
    return [account];
  }

  /** @override */
  revertFromAccounts(accountsMap) {
    const account = accountsMap.get(this.accountId);
    if (!account) return [];
    account.applyFlow(this.amount, 'expense');
    return [account];
  }
}

/**
 * Transferencia entre dos cuentas (incluye pago de tarjeta desde cuenta bancaria).
 */
class TransferTransaction extends Transaction {
  constructor(data = {}) {
    super({ ...data, type: 'transfer' });
    this.targetAccountId = data.targetAccountId || '';
    this.convertedTargetAmount = data.convertedTargetAmount !== undefined ? Number(data.convertedTargetAmount) : undefined;
  }

  /** @override */
  getTypeLabel() {
    return 'Transferencia';
  }

  /** @override */
  getAmountCssClass() {
    return 'amount-transfer';
  }

  /** @override */
  applyToAccounts(accountsMap, exchangeRate = 510) {
    const source = accountsMap.get(this.accountId);
    const target = accountsMap.get(this.targetAccountId);
    const touched = [];

    if (source) {
      source.applyFlow(this.amount, 'expense');
      touched.push(source);
    }
    if (target) {
      const targetAmount = source
        ? Account.convertCurrency(this.amount, source.currency, target.currency, exchangeRate)
        : this.amount;
      this.convertedTargetAmount = targetAmount;
      target.applyFlow(targetAmount, 'income');
      touched.push(target);
    }
    return touched;
  }

  /** @override */
  revertFromAccounts(accountsMap, exchangeRate = 510) {
    const source = accountsMap.get(this.accountId);
    const target = accountsMap.get(this.targetAccountId);
    const touched = [];

    if (source) {
      source.applyFlow(this.amount, 'income');
      touched.push(source);
    }
    if (target) {
      const targetAmount = this.convertedTargetAmount ?? (source
        ? Account.convertCurrency(this.amount, source.currency, target.currency, exchangeRate)
        : this.amount);
      target.applyFlow(targetAmount, 'expense');
      touched.push(target);
    }
    return touched;
  }
}
