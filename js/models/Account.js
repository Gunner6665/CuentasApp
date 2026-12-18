/**
 * Clase base para cuentas financieras.
 * Define el contrato polimórfico que implementan cuentas bancarias, tarjetas y asociaciones.
 */
class Account extends BaseEntity {
  /**
   * @param {Object} data
   */
  constructor(data = {}) {
    super(data);
    this.kind = data.kind || 'bank'; // 'bank' | 'credit_card' | 'association'
    this.name = (data.name || '').trim();
    this.institution = (data.institution || '').trim();
    this.currency = data.currency === 'USD' ? 'USD' : 'CRC';
    this.balance = Number(data.balance) || 0;
    this.color = data.color || '#2563eb';
    this.icon = data.icon || '🏦';
    this.includeInNetWorth = data.includeInNetWorth !== undefined ? Boolean(data.includeInNetWorth) : true;
    this.notes = (data.notes || '').trim();
  }

  /** @returns {string} Etiqueta legible del tipo de cuenta */
  getTypeLabel() {
    return 'Cuenta';
  }

  /** @returns {number} Saldo disponible real en la moneda propia de la cuenta */
  getAvailableBalance() {
    return this.balance;
  }

  /** @returns {number} Aporte al patrimonio neto en su moneda propia (+ activo, - pasivo) */
  getNetWorthContribution() {
    return this.includeInNetWorth ? this.balance : 0;
  }

  /**
   * Aplica el impacto de un movimiento sobre el saldo de la cuenta.
   * @param {number} amount - Monto positivo del movimiento.
   * @param {'expense'|'income'} flow - Dirección del flujo de dinero.
   */
  applyFlow(amount, flow) {
    const value = Math.abs(Number(amount) || 0);
    this.balance += flow === 'income' ? value : -value;
    this.touch();
  }

  /**
   * Convierte cualquier monto entre CRC y USD usando el tipo de cambio indicado.
   * @param {number} amount
   * @param {'CRC'|'USD'} fromCurrency
   * @param {'CRC'|'USD'} toCurrency
   * @param {number} exchangeRate - Colones por cada 1 Dólar.
   * @returns {number}
   */
  static convertCurrency(amount, fromCurrency, toCurrency, exchangeRate = 510) {
    const value = Number(amount) || 0;
    const rate = Math.max(1, Number(exchangeRate) || 510);
    if (fromCurrency === toCurrency) return value;
    if (fromCurrency === 'USD' && toCurrency === 'CRC') return value * rate;
    if (fromCurrency === 'CRC' && toCurrency === 'USD') return value / rate;
    return value;
  }

  /**
   * Fábrica estática que reconstruye la subclase correcta desde datos guardados.
   * @param {Object} data
   * @returns {Account}
   */
  static fromJSON(data) {
    if (!data) return null;
    if (data.kind === 'credit_card') return new CreditCardAccount(data);
    if (data.kind === 'association') return new AssociationAccount(data);
    return new BankAccount(data);
  }
}

/**
 * Representa cuentas bancarias, efectivo o cuentas de ahorro.
 */
class BankAccount extends Account {
  constructor(data = {}) {
    super({ ...data, kind: 'bank' });
    this.accountSubtype = data.accountSubtype || 'checking'; // 'checking' | 'savings' | 'cash'
    this.lastFour = (data.lastFour || '').slice(0, 4);
    if (!data.icon) {
      this.icon = this.accountSubtype === 'cash' ? '💵' : this.accountSubtype === 'savings' ? '🐷' : '🏦';
    }
  }

  /** @override */
  getTypeLabel() {
    const labels = {
      checking: 'Cuenta Bancaria',
      savings: 'Ahorros',
      cash: 'Efectivo'
    };
    return labels[this.accountSubtype] || 'Cuenta Bancaria';
  }
}

/**
 * Representa una tarjeta de crédito con límite, fechas de corte/pago y control de puntos.
 * Nota de diseño: `balance` almacena la deuda actual consumida (>= 0).
 */
class CreditCardAccount extends Account {
  constructor(data = {}) {
    super({ ...data, kind: 'credit_card', icon: data.icon || '💳', color: data.color || '#7c3aed' });
    this.creditLimit = Math.max(0, Number(data.creditLimit) || 0);
    this.cutOffDay = Number(data.cutOffDay) || 15;
    this.dueDay = Number(data.dueDay) || 5;
    this.lastFour = (data.lastFour || '').slice(0, 4);

    // Control de puntos / recompensas (por porcentaje % o por puntos con valor real)
    this.rewardMode = data.rewardMode === 'percent' ? 'percent' : 'points';
    this.rewardPercent = Math.max(0, Number(data.rewardPercent) || 0);
    this.pointsName = (data.pointsName || (this.rewardMode === 'percent' ? 'Cashback' : 'Puntos')).trim();
    this.pointsBalance = Math.max(0, Number(data.pointsBalance) || 0);
    // En modo 'points': cuántos puntos se ganan por cada `pointsStepAmount` gastado, y valor real de cada punto
    this.pointsStepAmount = Math.max(0.01, Number(data.pointsStepAmount) || (this.currency === 'CRC' ? 100 : 10));
    this.pointsPerStep = Math.max(0, Number(data.pointsPerStep ?? data.pointsPerTen) || 0);
    this.pointValue = data.pointValue !== undefined ? Math.max(0, Number(data.pointValue) || 0) : 1;

    // Estado del último corte (editable por el usuario y persistente al cumplir fecha de corte)
    this.statementBalance = (data.statementBalance !== undefined && data.statementBalance !== null && data.statementBalance !== '')
      ? Math.max(0, Number(data.statementBalance) || 0)
      : null;
    this.statementCutDate = data.statementCutDate || '';
    this.customNextCutDate = data.customNextCutDate || '';
  }

  /** @override */
  getTypeLabel() {
    return 'Tarjeta de Crédito';
  }

  /** @override */
  getAvailableBalance() {
    return Math.max(0, this.creditLimit - this.balance);
  }

  /** @override - La deuda de tarjeta resta al patrimonio neto */
  getNetWorthContribution() {
    return this.includeInNetWorth ? -this.balance : 0;
  }

  /** @override */
  applyFlow(amount, flow) {
    const value = Math.abs(Number(amount) || 0);
    this.balance += flow === 'expense' ? value : -value;
    if (flow === 'income' && this.statementBalance !== null) {
      this.statementBalance = Math.max(0, Math.round((this.statementBalance - value) * 100) / 100);
    }
    this.touch();
  }

  /** @returns {number} Porcentaje de utilización del límite (0 - 100+) */
  getUtilizationPercent() {
    if (this.creditLimit <= 0) return 0;
    return Math.round((this.balance / this.creditLimit) * 100);
  }

  /**
   * Calcula y suma puntos o cashback (con decimales) generados por un gasto.
   * @param {number} spentAmount
   * @returns {number}
   */
  earnPointsFromSpend(spentAmount) {
    if (spentAmount <= 0) return 0;
    let earned = 0;
    if (this.rewardMode === 'percent') {
      if (this.rewardPercent <= 0) return 0;
      earned = Math.round(((spentAmount * this.rewardPercent) / 100) * 100) / 100;
    } else {
      if (this.pointsPerStep <= 0) return 0;
      earned = Math.round(((spentAmount / this.pointsStepAmount) * this.pointsPerStep) * 100) / 100;
    }
    this.pointsBalance = Math.round((this.pointsBalance + earned) * 100) / 100;
    this.touch();
    return earned;
  }

  /** @returns {number} Valor equivalente en dinero real (moneda de la tarjeta) */
  getPointsCashValue() {
    if (this.rewardMode === 'percent') {
      return Math.round(this.pointsBalance * 100) / 100;
    }
    return Math.round((this.pointsBalance * this.pointValue) * 100) / 100;
  }

  /** Ajusta puntos/cashback manualmente permitiendo decimales (canje o corrección) */
  adjustPoints(delta) {
    const next = this.pointsBalance + (Number(delta) || 0);
    this.pointsBalance = Math.max(0, Math.round(next * 100) / 100);
    this.touch();
  }

  /** @private */
  static _formatCutDate(year, monthIndex, cutOffDay) {
    const date = new Date(year, monthIndex, 1);
    const y = date.getFullYear();
    const m = date.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const day = Math.min(Math.max(1, Number(cutOffDay) || 15), daysInMonth);
    return `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  /**
   * Calcula las fechas activas de corte y los montos: por pagar en el corte actual y acumulado para el próximo.
   * Si se cumplió la fecha del corte siguiente, congela automáticamente el nuevo saldo del corte.
   * @param {Transaction[]} transactions
   * @param {Date} [referenceDate]
   * @returns {{lastCutDate: string, nextCutDate: string, toPayAtCutOff: number, nextCutAccumulated: number, isManual: boolean}}
   */
  getBillingSummary(transactions = [], referenceDate = new Date()) {
    const y = referenceDate.getFullYear();
    const m = referenceDate.getMonth();
    const todayStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(referenceDate.getDate()).padStart(2, '0')}`;

    const thisMonthCut = CreditCardAccount._formatCutDate(y, m, this.cutOffDay);
    const schedLastCut = todayStr >= thisMonthCut
      ? thisMonthCut
      : CreditCardAccount._formatCutDate(y, m - 1, this.cutOffDay);
    const schedNextCut = todayStr >= thisMonthCut
      ? CreditCardAccount._formatCutDate(y, m + 1, this.cutOffDay)
      : thisMonthCut;

    let lastCutDate = this.statementCutDate || schedLastCut;
    let nextCutDate = this.customNextCutDate || schedNextCut;

    // Si ya pasamos la fecha de próximo corte guardada, el nuevo corte se cerró
    const cycleRolled = Boolean(this.statementCutDate) && (
      todayStr >= nextCutDate || schedLastCut > nextCutDate
    );

    if (cycleRolled) {
      lastCutDate = schedLastCut;
      nextCutDate = schedNextCut;
    }

    const nextCutExpenses = transactions
      .filter((t) =>
        t instanceof ExpenseTransaction &&
        t.accountId === this.id &&
        t.date > lastCutDate &&
        t.date <= nextCutDate
      )
      .reduce((sum, t) => sum + t.amount, 0);

    const nextCutRounded = Math.round(nextCutExpenses * 100) / 100;
    const totalDebt = Math.max(0, this.balance);

    if (!cycleRolled && this.statementBalance !== null) {
      const toPayAtCutOff = Math.min(totalDebt, Math.max(0, Math.round(this.statementBalance * 100) / 100));
      const nextCutAccumulated = Math.max(0, Math.round((totalDebt - toPayAtCutOff) * 100) / 100);
      return {
        lastCutDate,
        nextCutDate,
        toPayAtCutOff,
        nextCutAccumulated,
        isManual: true
      };
    }

    const nextCutAccumulated = Math.min(totalDebt, nextCutRounded);
    const toPayAtCutOff = Math.max(0, Math.round((totalDebt - nextCutAccumulated) * 100) / 100);

    return { lastCutDate, nextCutDate, toPayAtCutOff, nextCutAccumulated, isManual: false };
  }

  /**
   * Congela el valor del corte en la instancia cuando se cumple la fecha de corte.
   * @param {Transaction[]} transactions
   * @param {Date} [referenceDate]
   * @returns {boolean} True si cambió el estado y debe guardarse en BD.
   */
  syncCutOffSnapshot(transactions = [], referenceDate = new Date()) {
    const summary = this.getBillingSummary(transactions, referenceDate);
    if (!this.statementCutDate) {
      this.statementCutDate = summary.lastCutDate;
      this.touch();
      return true;
    }
    if (this.statementCutDate !== summary.lastCutDate) {
      this.statementCutDate = summary.lastCutDate;
      this.customNextCutDate = '';
      this.statementBalance = summary.toPayAtCutOff;
      this.touch();
      return true;
    }
    return false;
  }
}

/**
 * Representa cuentas de Asociación Solidarista o ahorros con rendimiento por intereses.
 */
class AssociationAccount extends Account {
  constructor(data = {}) {
    super({ ...data, kind: 'association', icon: data.icon || '🏛️', color: data.color || '#059669' });
    this.subAccountType = data.subAccountType || 'Ahorro Obrero';
    this.annualInterestRate = Math.max(0, Number(data.annualInterestRate) || 0);
    this.monthlyContribution = Math.max(0, Number(data.monthlyContribution) || 0);
    this.totalInterestEarned = Math.max(0, Number(data.totalInterestEarned) || 0);
  }

  /** @override */
  getTypeLabel() {
    return `Asociación · ${this.subAccountType}`;
  }

  /** @returns {number} Interés mensual estimado según saldo y tasa anual */
  getEstimatedMonthlyInterest() {
    return (Math.max(0, this.balance) * (this.annualInterestRate / 100)) / 12;
  }

  /** @returns {number} Interés anual estimado */
  getEstimatedAnnualInterest() {
    return Math.max(0, this.balance) * (this.annualInterestRate / 100);
  }

  /**
   * Capitaliza un monto de intereses ganado dentro del saldo de la asociación.
   * @param {number} interestAmount
   */
  capitalizeInterest(interestAmount) {
    const val = Math.max(0, Number(interestAmount) || 0);
    this.balance += val;
    this.totalInterestEarned += val;
    this.touch();
  }
}
