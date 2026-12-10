/**
 * Motor de Asesoría Financiera.
 * Consolida Colones y Dólares según tipo de cambio y analiza flujo, tarjetas,
 * Asociación Solidarista, presupuestos y cuotas/préstamos.
 */
class FinancialAdvisor {
  /**
   * Convierte un monto a la moneda principal configurada.
   * @private
   */
  _toPrimary(amount, currency, settings) {
    const target = settings?.currency || 'CRC';
    const rate = settings?.exchangeRate || 510;
    return Account.convertCurrency(amount, currency || target, target, rate);
  }

  /**
   * Genera un informe completo de salud financiera para el mes indicado (YYYY-MM).
   * @param {Object} state
   * @returns {Object}
   */
  analyze(state) {
    const { accounts, transactions, categories, plans = [], settings = {}, currentMonth } = state;
    const primaryCurrency = settings.currency || 'CRC';
    const accountsMap = new Map(accounts.map((a) => [a.id, a]));
    const monthTx = transactions.filter((t) => (t.date || '').startsWith(currentMonth));

    const txCurrency = (t) => t.currency || accountsMap.get(t.accountId)?.currency || primaryCurrency;

    const totalIncome = monthTx
      .filter((t) => t instanceof IncomeTransaction)
      .reduce((sum, t) => sum + this._toPrimary(t.amount, txCurrency(t), settings), 0);

    const totalExpense = monthTx
      .filter((t) => t instanceof ExpenseTransaction)
      .reduce((sum, t) => sum + this._toPrimary(t.amount, txCurrency(t), settings), 0);

    const netSavings = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 100) : 0;

    const bankAccounts = accounts.filter((a) => a instanceof BankAccount);
    const bankCRC = bankAccounts
      .filter((a) => a.currency === 'CRC')
      .reduce((sum, a) => sum + a.balance, 0);
    const bankUSD = bankAccounts
      .filter((a) => a.currency === 'USD')
      .reduce((sum, a) => sum + a.balance, 0);

    const bankLiquid = bankAccounts
      .filter((a) => a.includeInNetWorth)
      .reduce((sum, a) => sum + this._toPrimary(a.balance, a.currency, settings), 0);

    const associationTotal = accounts
      .filter((a) => a instanceof AssociationAccount && a.includeInNetWorth)
      .reduce((sum, a) => sum + this._toPrimary(a.balance, a.currency, settings), 0);

    const assets = bankLiquid + associationTotal;

    const cardDebt = accounts
      .filter((a) => a instanceof CreditCardAccount && a.includeInNetWorth)
      .reduce((sum, a) => sum + this._toPrimary(a.balance, a.currency, settings), 0);

    const plansDebt = plans
      .filter((p) => !p.isCompleted())
      .reduce((sum, p) => sum + this._toPrimary(p.getRemainingBalance(), p.currency, settings), 0);

    const debt = cardDebt + plansDebt;
    const netWorth = assets - debt;
    const insights = [];

    this._evaluateCashflow(insights, totalIncome, totalExpense, savingsRate);
    this._evaluateCreditCards(insights, accounts);
    this._evaluateAssociations(insights, accounts, settings);
    this._evaluatePlans(insights, plans);
    this._evaluateBudgets(insights, categories, monthTx, txCurrency, settings);
    this._evaluateLiquidity(insights, bankLiquid, debt);

    if (insights.length === 0) {
      insights.push({
        level: 'tip',
        title: 'Empieza registrando tus cuentas, asociación o tarjetas',
        detail: 'Configura tus saldos en colones o dólares, tus compras a tasa cero o préstamos y recibirás recomendaciones automáticas.'
      });
    }

    const score = this._calculateHealthScore({
      totalIncome, totalExpense, savingsRate, accounts, categories, monthTx, txCurrency, settings
    });

    return {
      score,
      primaryCurrency,
      totalIncome,
      totalExpense,
      netSavings,
      savingsRate,
      bankCRC,
      bankUSD,
      bankLiquid,
      associationTotal,
      assets,
      cardDebt,
      plansDebt,
      debt,
      netWorth,
      insights
    };
  }

  /** @private */
  _evaluateCashflow(insights, income, expense, savingsRate) {
    if (income === 0 && expense === 0) return;

    if (expense > income && income > 0) {
      insights.push({
        level: 'danger',
        title: 'Gastos superiores a tus ingresos este mes',
        detail: 'Has gastado más de lo que ingresaste. Revisa las cuentas de gastos con mayor consumo para recuperar equilibrio.'
      });
    } else if (income > 0 && savingsRate >= 20) {
      insights.push({
        level: 'success',
        title: `Excelente tasa de ahorro (${savingsRate}%)`,
        detail: 'Superas la meta recomendada del 20%. Puedes destinar parte del excedente a pagos anticipados o a tu Asociación.'
      });
    } else if (income > 0 && savingsRate < 10) {
      insights.push({
        level: 'warning',
        title: `Margen de ahorro ajustado (${savingsRate}%)`,
        detail: 'Tu ahorro mensual está por debajo del 10%. Revisa suscripciones y gastos hormiga.'
      });
    }
  }

  /** @private */
  _evaluateCreditCards(insights, accounts) {
    const cards = accounts.filter((a) => a instanceof CreditCardAccount);
    const todayDay = new Date().getDate();

    cards.forEach((card) => {
      const util = card.getUtilizationPercent();
      if (card.creditLimit > 0 && util >= 70) {
        insights.push({
          level: 'danger',
          title: `Uso crítico en ${card.name} (${util}%)`,
          detail: 'Usar más del 70% de tu límite afecta tu récord crediticio. Prioriza un abono mediante transferencia.'
        });
      } else if (card.creditLimit > 0 && util >= 30) {
        insights.push({
          level: 'warning',
          title: `Utilización moderada-alta en ${card.name} (${util}%)`,
          detail: 'Procura bajar la tarjeta debajo del 30% del límite antes de la fecha de corte.'
        });
      }

      const daysToDue = card.dueDay >= todayDay ? card.dueDay - todayDay : 30 - todayDay + card.dueDay;
      if (card.balance > 0 && daysToDue <= 5) {
        insights.push({
          level: 'warning',
          title: `Pago próximo en ${card.name} (día ${card.dueDay})`,
          detail: `Faltan ${daysToDue === 0 ? 'horas (es hoy)' : `${daysToDue} días`} para la fecha límite de pago.`
        });
      }

      const cashVal = card.getPointsCashValue();
      if (cashVal >= 1000 || card.pointsBalance >= 1000) {
        insights.push({
          level: 'tip',
          title: `${card.pointsBalance.toLocaleString('es-CR', { maximumFractionDigits: 2 })} ${card.pointsName} en ${card.name} (≈ ${cashVal.toLocaleString('es-CR', { maximumFractionDigits: 2 })} ${card.currency})`,
          detail: 'Puedes canjear tus puntos/cashback o aplicarlos al saldo antes de su vencimiento.'
        });
      }
    });
  }

  /** @private */
  _evaluateAssociations(insights, accounts, settings) {
    const assocAccounts = accounts.filter((a) => a instanceof AssociationAccount);
    if (assocAccounts.length === 0) return;

    const monthlyYield = assocAccounts.reduce(
      (sum, a) => sum + this._toPrimary(a.getEstimatedMonthlyInterest(), a.currency, settings),
      0
    );

    if (monthlyYield > 0) {
      insights.push({
        level: 'success',
        title: 'Rendimiento activo en tu Asociación Solidarista',
        detail: `Tus cuentas de asociación generan aproximadamente ${monthlyYield.toFixed(0)} ${settings.currency || 'CRC'} al mes en intereses.`
      });
    }
  }

  /** @private */
  _evaluatePlans(insights, plans) {
    const highRateLoans = plans.filter((p) => p instanceof LoanPlan && !p.isCompleted() && p.annualInterestRate >= 15);
    if (highRateLoans.length > 0) {
      insights.push({
        level: 'tip',
        title: `Préstamo con tasa alta (${highRateLoans[0].name}: ${highRateLoans[0].annualInterestRate}%)`,
        detail: 'Usa la calculadora de pagos anticipados en la pestaña Cuotas para ver cuánto interés ahorras abonando extra al capital.'
      });
    }
  }

  /** @private */
  _evaluateBudgets(insights, categories, monthTx, txCurrency, settings) {
    const expenseCategories = categories.filter((c) => c.type === 'expense' && c.monthlyBudget > 0);
    expenseCategories.forEach((cat) => {
      const spent = monthTx
        .filter((t) => t instanceof ExpenseTransaction && t.categoryId === cat.id)
        .reduce((sum, t) => sum + this._toPrimary(t.amount, txCurrency(t), settings), 0);

      const pct = Math.round((spent / cat.monthlyBudget) * 100);
      if (pct >= 100) {
        insights.push({
          level: 'danger',
          title: `Presupuesto excedido en ${cat.name} (${pct}%)`,
          detail: 'Superaste el límite mensual asignado para esta cuenta de gastos.'
        });
      } else if (pct >= 80) {
        insights.push({
          level: 'warning',
          title: `${cat.name} al ${pct}% de su presupuesto`,
          detail: 'Estás cerca de alcanzar el tope mensual.'
        });
      }
    });
  }

  /** @private */
  _evaluateLiquidity(insights, assets, debt) {
    if (debt > 0 && assets > debt * 1.5) {
      insights.push({
        level: 'tip',
        title: 'Liquidez sólida frente a tus deudas',
        detail: 'Tus activos cubren con holgura tus deudas; considera adelantar cuotas de préstamos con interés.'
      });
    }
  }

  /** @private */
  _calculateHealthScore({ totalIncome, totalExpense, savingsRate, accounts, categories, monthTx, txCurrency, settings }) {
    let score = 70;
    if (totalIncome > 0) {
      if (savingsRate >= 20) score += 15;
      else if (savingsRate >= 10) score += 5;
      else if (totalExpense > totalIncome) score -= 20;
    }

    const cards = accounts.filter((a) => a instanceof CreditCardAccount && a.creditLimit > 0);
    if (cards.length > 0) {
      const avgUtil = cards.reduce((s, c) => s + c.getUtilizationPercent(), 0) / cards.length;
      if (avgUtil <= 30) score += 10;
      else if (avgUtil >= 70) score -= 20;
      else score -= 5;
    }

    const overBudgetCount = categories
      .filter((c) => c.type === 'expense' && c.monthlyBudget > 0)
      .filter((cat) => {
        const spent = monthTx
          .filter((t) => t instanceof ExpenseTransaction && t.categoryId === cat.id)
          .reduce((s, t) => s + this._toPrimary(t.amount, txCurrency(t), settings), 0);
        return spent > cat.monthlyBudget;
      }).length;

    score -= overBudgetCount * 7;
    return Math.max(10, Math.min(100, Math.round(score)));
  }
}
