/**
 * Clase base para planes de financiamiento (Compras a Tasa Cero, Mensualidades y Préstamos).
 * Permite herencia, cálculo polimórfico de cuotas y simulación de pagos anticipados.
 */
class FinancingPlan extends BaseEntity {
  /**
   * @param {Object} data
   */
  constructor(data = {}) {
    super(data);
    this.planType = data.planType || 'zero_rate'; // 'zero_rate' | 'loan'
    this.name = (data.name || '').trim();
    this.currency = data.currency === 'USD' ? 'USD' : 'CRC';
    this.totalAmount = Math.max(0, Number(data.totalAmount) || 0);
    this.monthsTotal = Math.max(1, parseInt(data.monthsTotal, 10) || 12);
    this.monthsPaid = Math.max(0, parseInt(data.monthsPaid, 10) || 0);
    this.extraPaidPrincipal = Math.max(0, Number(data.extraPaidPrincipal) || 0);
    this.linkedAccountId = data.linkedAccountId || '';
    this.startDate = data.startDate || new Date().toISOString().slice(0, 10);
    this.annualInterestRate = Math.max(0, Number(data.annualInterestRate) || 0);
  }

  /** @returns {string} */
  getTypeLabel() {
    return 'Plan de Pago';
  }

  /** @returns {number} Cuota mensual calculada */
  getMonthlyPayment() {
    return this.totalAmount / this.monthsTotal;
  }

  /** @returns {number} Saldo pendiente actual */
  getRemainingBalance() {
    return Math.max(0, this.totalAmount - this.getMonthlyPayment() * this.monthsPaid - this.extraPaidPrincipal);
  }

  /** @returns {number} Porcentaje de avance (0 - 100) */
  getProgressPercent() {
    if (this.totalAmount <= 0) return 100;
    const paid = this.totalAmount - this.getRemainingBalance();
    return Math.min(100, Math.max(0, Math.round((paid / this.totalAmount) * 100)));
  }

  /** @returns {boolean} */
  isCompleted() {
    return this.getRemainingBalance() <= 0.01 || this.monthsPaid >= this.monthsTotal;
  }

  /**
   * Simula el impacto de abonar un pago anticipado único o mensual extra.
   * @param {number} extraOneTime - Abono extraordinario hoy.
   * @param {number} extraMonthly - Abono adicional cada mes.
   * @returns {{newMonthsRemaining: number, monthsSaved: number, interestSaved: number, currentInterestPending: number}}
   */
  simulatePrepayment(extraOneTime = 0, extraMonthly = 0) {
    return {
      newMonthsRemaining: Math.max(0, this.monthsTotal - this.monthsPaid),
      monthsSaved: 0,
      interestSaved: 0,
      currentInterestPending: 0
    };
  }

  /**
   * Reconstruye la subclase adecuada desde JSON.
   * @param {Object} data
   * @returns {FinancingPlan}
   */
  static fromJSON(data) {
    if (!data) return null;
    if (data.planType === 'loan') return new LoanPlan(data);
    return new ZeroRatePlan(data);
  }
}

/**
 * Compra a Tasa Cero o Mensualidad sin intereses (0% interés).
 */
class ZeroRatePlan extends FinancingPlan {
  constructor(data = {}) {
    super({ ...data, planType: 'zero_rate', annualInterestRate: 0 });
  }

  /** @override */
  getTypeLabel() {
    return 'Tasa Cero / Mensualidad';
  }

  /** @override */
  simulatePrepayment(extraOneTime = 0, extraMonthly = 0) {
    const remaining = this.getRemainingBalance();
    const baseQuota = this.getMonthlyPayment();
    const normalMonths = baseQuota > 0 ? Math.ceil(remaining / baseQuota) : 0;

    const afterOneTime = Math.max(0, remaining - Math.max(0, extraOneTime));
    const effectiveQuota = baseQuota + Math.max(0, extraMonthly);
    const newMonths = effectiveQuota > 0 ? Math.ceil(afterOneTime / effectiveQuota) : 0;

    return {
      newMonthsRemaining: newMonths,
      monthsSaved: Math.max(0, normalMonths - newMonths),
      interestSaved: 0,
      currentInterestPending: 0
    };
  }
}

/**
 * Préstamo con interés anual (sistema francés de cuota nivelada) y cálculo de abonos anticipados.
 */
class LoanPlan extends FinancingPlan {
  constructor(data = {}) {
    super({ ...data, planType: 'loan' });
  }

  /** @override */
  getTypeLabel() {
    return 'Préstamo';
  }

  /** @returns {number} Tasa mensual decimal */
  getMonthlyRate() {
    return this.annualInterestRate / 100 / 12;
  }

  /** @override - Fórmula de cuota fija mensual (amortización francesa) */
  getMonthlyPayment() {
    const r = this.getMonthlyRate();
    const n = this.monthsTotal;
    if (r <= 0) return this.totalAmount / n;
    return (this.totalAmount * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1);
  }

  /**
   * Calcula el saldo insoluto real tras `monthsPaid` cuotas normales menos abonos extraordinarios.
   * @override
   */
  getRemainingBalance() {
    const r = this.getMonthlyRate();
    const quota = this.getMonthlyPayment();
    let balance = this.totalAmount;

    for (let i = 0; i < this.monthsPaid; i += 1) {
      if (balance <= 0) break;
      const interest = balance * r;
      const principal = Math.min(balance, quota - interest);
      balance -= principal;
    }

    return Math.max(0, balance - this.extraPaidPrincipal);
  }

  /**
   * Simula el ahorro real en meses e intereses al realizar pagos anticipados al capital.
   * @override
   */
  simulatePrepayment(extraOneTime = 0, extraMonthly = 0) {
    const startingBalance = this.getRemainingBalance();
    const quota = this.getMonthlyPayment();
    const r = this.getMonthlyRate();

    const runSchedule = (initialBal, monthlyAddition) => {
      let bal = Math.max(0, initialBal);
      let months = 0;
      let totalInterest = 0;
      const maxIter = 600;

      while (bal > 0.01 && months < maxIter) {
        const interest = bal * r;
        const payment = quota + monthlyAddition;
        if (payment <= interest && r > 0) {
          return { months: maxIter, totalInterest };
        }
        const principal = Math.min(bal, payment - interest);
        bal -= principal;
        totalInterest += interest;
        months += 1;
      }
      return { months, totalInterest };
    };

    const baseline = runSchedule(startingBalance, 0);
    const simulated = runSchedule(Math.max(0, startingBalance - Math.max(0, extraOneTime)), Math.max(0, extraMonthly));

    return {
      newMonthsRemaining: simulated.months,
      monthsSaved: Math.max(0, baseline.months - simulated.months),
      interestSaved: Math.max(0, baseline.totalInterest - simulated.totalInterest),
      currentInterestPending: baseline.totalInterest
    };
  }
}
