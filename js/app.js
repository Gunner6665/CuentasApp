/**
 * Controlador principal de CuentasApp.
 * Orquesta estado, persistencia IndexedDB, temas/colores, PWA offline y vistas polimórficas.
 */
class FinanceApp {
  constructor() {
    this.db = new DatabaseService();
    this.backup = new BackupService(this.db);
    this.advisor = new FinancialAdvisor();
    this.modals = new ModalManager(this);

    this.accounts = [];
    this.transactions = [];
    this.categories = [];
    this.plans = [];
    this.settings = {
      id: 'app_settings',
      currency: 'CRC',
      exchangeRate: 510,
      theme: 'light',
      accentColor: '#1d4ed8',
      pinHash: ''
    };
    this.storageEstimate = null;
    this.deferredInstallPrompt = null;

    this.currentViewName = 'dashboard';
    this.currentMonth = new Date().toISOString().slice(0, 7);

    // Mapa polimórfico de vistas
    this.views = {
      dashboard: new DashboardView(this),
      transactions: new TransactionsView(this),
      accounts: new AccountsView(this),
      plans: new PlansView(this),
      advisor: new AdvisorView(this),
      settings: new SettingsView(this)
    };

    this.mainEl = document.getElementById('appMain');
    this.monthLabelEl = document.getElementById('currentMonthLabel');
    this.subtitleEl = document.getElementById('headerSubtitle');
    this.toastEl = document.getElementById('toast');
  }

  /** Inicializa BD, PWA offline, apariencia y PIN */
  async init() {
    this.registerServiceWorker();
    this.listenInstallPrompt();

    await this.db.init();
    await this.loadState();
    await this.seedDefaultsIfEmpty();
    this.applyAppearance();
    this.bindGlobalEvents();
    this.updateMonthLabel();

    if (this.settings.pinHash) {
      this.showPinLock();
    } else {
      this.renderCurrentView();
    }
  }

  /** Registra el Service Worker para trabajo 100% sin conexión a internet */
  registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  /** Captura el evento nativo para instalar la app en Android/Chrome */
  listenInstallPrompt() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredInstallPrompt = e;
      if (this.currentViewName === 'settings') {
        this.renderCurrentView();
      }
    });
  }

  async promptInstallPwa() {
    if (!this.deferredInstallPrompt) return;
    this.deferredInstallPrompt.prompt();
    await this.deferredInstallPrompt.userChoice;
    this.deferredInstallPrompt = null;
    this.renderCurrentView();
  }

  /** Carga e hidrata instancias OOP desde IndexedDB */
  async loadState() {
    const [rawAccounts, rawTx, rawCats, rawPlans, rawSettings, estimate] = await Promise.all([
      this.db.getAll('accounts'),
      this.db.getAll('transactions'),
      this.db.getAll('categories'),
      this.db.getAll('plans'),
      this.db.getById('settings', 'app_settings'),
      this.db.getStorageEstimate()
    ]);

    this.accounts = rawAccounts.map((a) => Account.fromJSON(a));
    this.transactions = rawTx.map((t) => Transaction.fromJSON(t));
    this.categories = rawCats.map((c) => Category.fromJSON(c));
    this.plans = (rawPlans || []).map((p) => FinancingPlan.fromJSON(p));
    this.settings = {
      id: 'app_settings',
      currency: 'CRC',
      exchangeRate: 510,
      theme: 'light',
      accentColor: '#1d4ed8',
      pinHash: '',
      ...(rawSettings || {})
    };
    this.storageEstimate = estimate;
    await this.syncCardCutOffs();
  }

  /** Congela automáticamente el saldo al corte en tarjetas cuya fecha de corte ya se cumplió */
  async syncCardCutOffs() {
    const updated = [];
    this.accounts.forEach((acc) => {
      if (acc instanceof CreditCardAccount && acc.syncCutOffSnapshot(this.transactions)) {
        updated.push(acc);
      }
    });
    if (updated.length > 0) {
      await this.db.putMany('accounts', updated);
    }
  }

  async seedDefaultsIfEmpty() {
    if (this.categories.length === 0) {
      this.categories = Category.getDefaults();
      await this.db.putMany('categories', this.categories);
    }
    if (this.accounts.length === 0) {
      const cash = new BankAccount({
        id: 'acc_cash_default',
        name: 'Efectivo / Cartera',
        accountSubtype: 'cash',
        currency: this.settings.currency || 'CRC',
        balance: 0
      });
      this.accounts = [cash];
      await this.db.put('accounts', cash);
    }
  }

  /** Aplica tema diurno/nocturno y color principal elegido */
  applyAppearance() {
    const theme = this.settings.theme === 'dark' ? 'dark' : 'light';
    const accent = this.settings.accentColor || '#1d4ed8';

    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.setProperty('--primary', accent);
    document.documentElement.style.setProperty('--primary-dark', this._darkenHex(accent, 0.25));
    document.documentElement.style.setProperty('--primary-soft', `${accent}24`);

    const meta = document.getElementById('themeColorMeta');
    if (meta) meta.setAttribute('content', accent);

    const toggleBtn = document.getElementById('toggleThemeBtn');
    if (toggleBtn) toggleBtn.textContent = theme === 'dark' ? '☀️' : '🌙';
  }

  /** Oscurece un color HEX para degradados del header y botones */
  _darkenHex(hex, amount = 0.25) {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return '#1e3a8a';
    const num = parseInt(clean, 16);
    const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
    const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
    const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  }

  async setTheme(theme) {
    this.settings.theme = theme === 'dark' ? 'dark' : 'light';
    await this.db.put('settings', this.settings);
    this.applyAppearance();
    if (this.currentViewName === 'settings') this.renderCurrentView();
  }

  async setAccentColor(hex) {
    this.settings.accentColor = hex;
    await this.db.put('settings', this.settings);
    this.applyAppearance();
    if (this.currentViewName === 'settings') this.renderCurrentView();
  }

  bindGlobalEvents() {
    document.querySelectorAll('#bottomNav .nav-item').forEach((btn) => {
      btn.addEventListener('click', () => this.navigate(btn.dataset.view));
    });

    document.getElementById('addTransactionFab').addEventListener('click', () => {
      this.modals.openTransactionModal();
    });

    document.getElementById('prevMonthBtn').addEventListener('click', () => this.shiftMonth(-1));
    document.getElementById('nextMonthBtn').addEventListener('click', () => this.shiftMonth(1));

    document.getElementById('toggleThemeBtn').addEventListener('click', () => {
      this.setTheme(this.settings.theme === 'dark' ? 'light' : 'dark');
    });

    document.getElementById('openSettingsBtn').addEventListener('click', () => {
      this.navigate('settings');
    });

    document.getElementById('lockAppBtn').addEventListener('click', () => {
      if (this.settings.pinHash) {
        this.showPinLock();
      } else {
        this.modals.openPinSetupModal();
      }
    });

    document.getElementById('pinSubmitBtn').addEventListener('click', () => this.verifyPin());
    document.getElementById('pinInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.verifyPin();
    });
  }

  navigate(viewName) {
    if (!this.views[viewName]) return;
    this.currentViewName = viewName;

    document.querySelectorAll('#bottomNav .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    const subtitles = {
      dashboard: 'Resumen financiero',
      transactions: 'Libro de movimientos',
      accounts: 'Bancos, asociación y tarjetas',
      plans: 'Tasa cero y préstamos',
      advisor: 'Asesor y gráficos',
      settings: 'Ajustes, temas y respaldo'
    };
    this.subtitleEl.textContent = subtitles[viewName] || 'Finanzas personales';
    this.renderCurrentView();
  }

  shiftMonth(delta) {
    const [year, month] = this.currentMonth.split('-').map(Number);
    const nextDate = new Date(year, month - 1 + delta, 1);
    const y = nextDate.getFullYear();
    const m = String(nextDate.getMonth() + 1).padStart(2, '0');
    this.currentMonth = `${y}-${m}`;
    this.updateMonthLabel();
    this.renderCurrentView();
  }

  updateMonthLabel() {
    const [year, month] = this.currentMonth.split('-').map(Number);
    const date = new Date(year, month - 1, 1);
    this.monthLabelEl.textContent = new Intl.DateTimeFormat('es-CR', {
      month: 'long',
      year: 'numeric'
    }).format(date);
  }

  renderCurrentView() {
    const view = this.views[this.currentViewName];
    const state = {
      accounts: this.accounts,
      transactions: this.transactions,
      categories: this.categories,
      plans: this.plans,
      settings: this.settings,
      currentMonth: this.currentMonth,
      storageEstimate: this.storageEstimate
    };
    this.mainEl.innerHTML = view.render(state);
    view.bindEvents(this.mainEl);
  }

  getAccountById(id) {
    return this.accounts.find((a) => a.id === id) || null;
  }

  getCategoryById(id) {
    return this.categories.find((c) => c.id === id) || null;
  }

  escape(value) {
    return this.views.dashboard.escapeHTML(value);
  }

  // =========================================================
  // Operaciones de negocio
  // =========================================================

  async saveAccount(payload) {
    const existing = payload.id ? this.getAccountById(payload.id) : null;
    const account = Account.fromJSON({
      ...payload,
      createdAt: existing ? existing.createdAt : undefined
    });
    await this.db.put('accounts', account);

    const idx = this.accounts.findIndex((a) => a.id === account.id);
    if (idx >= 0) this.accounts[idx] = account;
    else this.accounts.push(account);

    this.showToast('Cuenta guardada');
    this.renderCurrentView();
  }

  async deleteAccount(accountId) {
    const acc = this.getAccountById(accountId);
    const label = acc ? `"${acc.name}"` : 'esta cuenta';
    const ok = await this.confirmAction(
      '¿Eliminar cuenta?',
      `Se eliminará ${label} de tu lista de cuentas. Tus movimientos pasados no se borrarán.`
    );
    if (!ok) return false;

    await this.db.delete('accounts', accountId);
    this.accounts = this.accounts.filter((a) => a.id !== accountId);
    this.showToast('Cuenta eliminada');
    this.renderCurrentView();
    return true;
  }

  async capitalizeAssociationInterest(accountId, interestAmount) {
    const acc = this.getAccountById(accountId);
    if (!(acc instanceof AssociationAccount) || interestAmount <= 0) return;

    acc.capitalizeInterest(interestAmount);
    await this.db.put('accounts', acc);

    // Registra también el ingreso informativo en el historial sin duplicar saldo
    const tx = new IncomeTransaction({
      accountId: acc.id,
      amount: interestAmount,
      currency: acc.currency,
      date: new Date().toISOString().slice(0, 10),
      categoryId: 'cat_other_in',
      description: `Intereses ${acc.name}`
    });
    await this.db.put('transactions', tx);
    this.transactions.push(tx);

    this.showToast('Interés capitalizado en la Asociación');
    this.renderCurrentView();
  }

  async adjustCardPoints(cardId, delta) {
    const card = this.getAccountById(cardId);
    if (!(card instanceof CreditCardAccount)) return;
    card.adjustPoints(delta);
    await this.db.put('accounts', card);
    this.showToast(`Puntos actualizados: ${card.pointsBalance.toLocaleString('es-CR', { maximumFractionDigits: 2 })}`);
    this.renderCurrentView();
  }

  async saveCardCutOff(cardId, payload) {
    const card = this.getAccountById(cardId);
    if (!(card instanceof CreditCardAccount)) return;

    if (payload.resetAuto) {
      card.statementBalance = null;
      card.statementCutDate = '';
      card.customNextCutDate = '';
      card.touch();
      await this.db.put('accounts', card);
      this.showToast('Corte restablecido a cálculo automático');
      this.renderCurrentView();
      return;
    }

    card.statementBalance = Math.max(0, Number(payload.statementBalance) || 0);
    card.statementCutDate = payload.statementCutDate || '';
    card.customNextCutDate = payload.customNextCutDate || '';

    if (payload.syncTotalDebt) {
      const nextCutExpenses = this.transactions
        .filter((t) =>
          t instanceof ExpenseTransaction &&
          t.accountId === card.id &&
          t.date > card.statementCutDate &&
          t.date <= card.customNextCutDate
        )
        .reduce((sum, t) => sum + t.amount, 0);
      card.balance = Math.round((card.statementBalance + nextCutExpenses) * 100) / 100;
    } else if (card.statementBalance > card.balance) {
      card.balance = card.statementBalance;
    }

    card.touch();
    await this.db.put('accounts', card);
    this.showToast('Corte de tarjeta actualizado');
    this.renderCurrentView();
  }

  async saveTransaction(payload) {
    const accountsMap = new Map(this.accounts.map((a) => [a.id, a]));
    const existing = payload.id ? this.transactions.find((t) => t.id === payload.id) : null;
    const rate = this.settings.exchangeRate || 510;

    const touchedSet = new Set();
    if (existing) {
      existing.revertFromAccounts(accountsMap, rate).forEach((acc) => touchedSet.add(acc));
    }

    const tx = Transaction.fromJSON({
      ...payload,
      createdAt: existing ? existing.createdAt : undefined
    });
    tx.applyToAccounts(accountsMap, rate).forEach((acc) => touchedSet.add(acc));

    await this.db.put('transactions', tx);
    if (touchedSet.size > 0) {
      await this.db.putMany('accounts', Array.from(touchedSet));
    }

    if (existing) {
      const idx = this.transactions.findIndex((t) => t.id === tx.id);
      this.transactions[idx] = tx;
    } else {
      this.transactions.push(tx);
    }

    this.showToast(tx.pointsEarned > 0
      ? `Movimiento guardado (+${tx.pointsEarned} pts)`
      : 'Movimiento guardado');
    this.renderCurrentView();
  }

  async deleteTransaction(txId) {
    const existing = this.transactions.find((t) => t.id === txId);
    if (!existing) return false;

    const ok = await this.confirmAction(
      '¿Eliminar movimiento?',
      `¿Estás seguro de eliminar "${existing.description || existing.getTypeLabel()}"? Se revertirá su monto en la cuenta.`
    );
    if (!ok) return false;

    const accountsMap = new Map(this.accounts.map((a) => [a.id, a]));
    const touched = existing.revertFromAccounts(accountsMap, this.settings.exchangeRate || 510);

    await this.db.delete('transactions', txId);
    if (touched.length > 0) {
      await this.db.putMany('accounts', touched);
    }

    this.transactions = this.transactions.filter((t) => t.id !== txId);
    this.showToast('Movimiento eliminado');
    this.renderCurrentView();
    return true;
  }

  async savePlan(payload) {
    const existing = payload.id ? this.plans.find((p) => p.id === payload.id) : null;
    const plan = FinancingPlan.fromJSON({
      ...payload,
      createdAt: existing ? existing.createdAt : undefined
    });
    await this.db.put('plans', plan);

    const idx = this.plans.findIndex((p) => p.id === plan.id);
    if (idx >= 0) this.plans[idx] = plan;
    else this.plans.push(plan);

    this.showToast('Plan guardado');
    this.renderCurrentView();
  }

  async deletePlan(planId) {
    const plan = this.plans.find((p) => p.id === planId);
    const ok = await this.confirmAction(
      '¿Eliminar plan de cuotas?',
      `¿Seguro que deseas eliminar "${plan ? plan.name : 'este plan'}"?`
    );
    if (!ok) return false;

    await this.db.delete('plans', planId);
    this.plans = this.plans.filter((p) => p.id !== planId);
    this.showToast('Plan eliminado');
    this.renderCurrentView();
    return true;
  }

  async payPlanInstallment(planId, accountId, payDate) {
    const plan = this.plans.find((p) => p.id === planId);
    if (!plan || plan.isCompleted()) return;

    const quota = plan.getMonthlyPayment();
    plan.monthsPaid += 1;
    plan.touch();
    await this.db.put('plans', plan);

    if (accountId) {
      const account = this.getAccountById(accountId);
      const debitAmount = account
        ? Account.convertCurrency(quota, plan.currency, account.currency, this.settings.exchangeRate || 510)
        : quota;
      await this.saveTransaction({
        type: 'expense',
        amount: Number(debitAmount.toFixed(2)),
        date: payDate || new Date().toISOString().slice(0, 10),
        accountId,
        categoryId: 'cat_home',
        description: `Cuota ${plan.monthsPaid}/${plan.monthsTotal} · ${plan.name}`
      });
    } else {
      this.showToast(`Cuota ${plan.monthsPaid}/${plan.monthsTotal} registrada`);
      this.renderCurrentView();
    }
  }

  async applyExtraPrincipalToPlan(planId, extraAmount, sourceAccountId, payDate) {
    const plan = this.plans.find((p) => p.id === planId);
    if (!plan || extraAmount <= 0) return;

    const remaining = plan.getRemainingBalance();
    const appliedAmount = Math.min(remaining, extraAmount);
    plan.extraPaidPrincipal += appliedAmount;
    plan.touch();
    await this.db.put('plans', plan);

    if (sourceAccountId) {
      const account = this.getAccountById(sourceAccountId);
      const debitAmount = account
        ? Account.convertCurrency(appliedAmount, plan.currency, account.currency, this.settings.exchangeRate || 510)
        : appliedAmount;

      await this.saveTransaction({
        type: 'expense',
        amount: Number(debitAmount.toFixed(2)),
        date: payDate || new Date().toISOString().slice(0, 10),
        accountId: sourceAccountId,
        categoryId: 'cat_home',
        description: `Abono anticipado · ${plan.name}`
      });
      this.showToast('Abono anticipado aplicado y descontado de la cuenta');
    } else {
      this.showToast('Abono anticipado aplicado al capital');
      this.renderCurrentView();
    }
  }

  async saveCategory(payload) {
    const cat = Category.fromJSON(payload);
    await this.db.put('categories', cat);
    const idx = this.categories.findIndex((c) => c.id === cat.id);
    if (idx >= 0) this.categories[idx] = cat;
    else this.categories.push(cat);
    this.renderCurrentView();
  }

  async deleteCategory(catId) {
    const cat = this.getCategoryById(catId);
    const ok = await this.confirmAction(
      '¿Eliminar cuenta de gastos?',
      `¿Seguro que deseas eliminar la categoría "${cat ? cat.name : ''}"?`
    );
    if (!ok) return false;

    await this.db.delete('categories', catId);
    this.categories = this.categories.filter((c) => c.id !== catId);
    this.renderCurrentView();
    return true;
  }

  async updateSetting(key, value) {
    this.settings[key] = value;
    await this.db.put('settings', this.settings);
    this.showToast('Configuración actualizada');
    this.renderCurrentView();
  }

  // =========================================================
  // Seguridad (PIN) y Respaldos
  // =========================================================

  async setPin(pin) {
    const hash = await SecurityService.hashSecret(pin);
    await this.updateSetting('pinHash', hash);
    this.showToast('PIN de seguridad activado');
  }

  async removePin() {
    await this.updateSetting('pinHash', '');
    this.showToast('PIN desactivado');
  }

  showPinLock() {
    document.getElementById('pinError').classList.add('hidden');
    const input = document.getElementById('pinInput');
    input.value = '';
    document.getElementById('pinOverlay').classList.remove('hidden');
    setTimeout(() => input.focus(), 80);
  }

  async verifyPin() {
    const input = document.getElementById('pinInput');
    const candidateHash = await SecurityService.hashSecret(input.value.trim());
    if (candidateHash === this.settings.pinHash) {
      document.getElementById('pinOverlay').classList.add('hidden');
      this.renderCurrentView();
    } else {
      document.getElementById('pinError').classList.remove('hidden');
      input.value = '';
      input.focus();
    }
  }

  async exportBackup(encrypted) {
    try {
      let password = '';
      if (encrypted) {
        password = prompt('Ingresa una contraseña para cifrar el respaldo:') || '';
        if (!password.trim()) {
          this.showToast('Exportación cancelada');
          return;
        }
      }
      const summary = await this.backup.exportBackup(password);
      this.showToast(`Respaldo descargado (${summary.transactions} mov., ${summary.accounts} cuentas)`);
    } catch (err) {
      this.showToast(err.message || 'No se pudo generar el respaldo');
    }
  }

  async restoreBackupFile(file) {
    try {
      const content = await file.text();
      const summary = await this.backup.restoreFromText(content, async () => {
        return prompt('Este respaldo está cifrado. Ingresa la contraseña:') || '';
      });
      await this.loadState();
      this.applyAppearance();
      this.renderCurrentView();
      this.showToast(`Restaurado: ${summary.accounts} cuentas y ${summary.transactions} movimientos`);
    } catch (err) {
      this.showToast(err.message || 'Error al restaurar respaldo');
    }
  }

  /**
   * Diálogo de confirmación dentro de la app antes de borrar cualquier dato.
   * @param {string} title
   * @param {string} message
   * @returns {Promise<boolean>}
   */
  confirmAction(title, message) {
    return new Promise((resolve) => {
      const overlay = document.getElementById('confirmOverlay');
      const titleEl = document.getElementById('confirmTitle');
      const msgEl = document.getElementById('confirmMessage');
      const cancelBtn = document.getElementById('confirmCancelBtn');
      const acceptBtn = document.getElementById('confirmAcceptBtn');

      titleEl.textContent = title;
      msgEl.textContent = message;
      overlay.classList.remove('hidden');

      const cleanup = (result) => {
        overlay.classList.add('hidden');
        cancelBtn.removeEventListener('click', onCancel);
        acceptBtn.removeEventListener('click', onAccept);
        resolve(result);
      };
      const onCancel = () => cleanup(false);
      const onAccept = () => cleanup(true);

      cancelBtn.addEventListener('click', onCancel);
      acceptBtn.addEventListener('click', onAccept);
    });
  }

  async refreshAppCache() {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
      location.reload();
    } catch (_) {
      location.reload();
    }
  }

  async confirmFactoryReset() {
    if (!confirm('¿Seguro que deseas borrar todos los datos locales? Haz un respaldo antes si quieres conservarlos.')) {
      return;
    }
    await this.db.replaceAll({ accounts: [], transactions: [], categories: [], plans: [], settings: [] });
    this.accounts = [];
    this.transactions = [];
    this.categories = [];
    this.plans = [];
    this.settings = { id: 'app_settings', currency: 'CRC', exchangeRate: 510, theme: 'light', accentColor: '#1d4ed8', pinHash: '' };
    await this.seedDefaultsIfEmpty();
    this.applyAppearance();
    this.showToast('Datos restablecidos');
    this.navigate('dashboard');
  }

  showToast(message) {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 2800);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.cuentasApp = new FinanceApp();
  window.cuentasApp.init();
});
