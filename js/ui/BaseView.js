/**
 * Clase base abstracta para todas las vistas de la interfaz.
 * Centraliza formateadores de moneda (Colones CRC / Dólares USD), conversión y componentes comunes.
 */
class BaseView {
  /**
   * @param {FinanceApp} app
   */
  constructor(app) {
    this.app = app;
  }

  /** @override */
  render(state) {
    return '';
  }

  bindEvents(container) {}

  /**
   * Formatea cantidades en Colones (₡) o Dólares ($).
   * @param {number} amount
   * @param {'CRC'|'USD'} [currency]
   * @returns {string}
   */
  formatMoney(amount, currency) {
    const targetCurrency = currency || this.app.settings.currency || 'CRC';
    const num = Number(amount) || 0;
    try {
      const formatted = new Intl.NumberFormat('es-CR', {
        minimumFractionDigits: targetCurrency === 'CRC' ? 0 : 2,
        maximumFractionDigits: 2
      }).format(num);
      return targetCurrency === 'CRC' ? `₡${formatted}` : `$${formatted}`;
    } catch (_) {
      return targetCurrency === 'CRC' ? `₡${num.toFixed(0)}` : `$${num.toFixed(2)}`;
    }
  }

  /**
   * Convierte un monto a la moneda principal del usuario usando el tipo de cambio configurado.
   * @param {number} amount
   * @param {'CRC'|'USD'} fromCurrency
   * @returns {number}
   */
  toPrimary(amount, fromCurrency) {
    const primary = this.app.settings.currency || 'CRC';
    const rate = this.app.settings.exchangeRate || 510;
    return Account.convertCurrency(amount, fromCurrency || primary, primary, rate);
  }

  /**
   * Escapa caracteres especiales HTML.
   * @param {string} value
   * @returns {string}
   */
  escapeHTML(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Renderiza una fila de movimiento reutilizable.
   * @param {Transaction} tx
   * @returns {string}
   */
  renderTransactionRow(tx) {
    const account = this.app.getAccountById(tx.accountId);
    const category = this.app.getCategoryById(tx.categoryId);
    const targetAccount = tx instanceof TransferTransaction ? this.app.getAccountById(tx.targetAccountId) : null;
    const txCurrency = tx.currency || account?.currency || this.app.settings.currency || 'CRC';

    const icon = tx instanceof TransferTransaction ? '🔁' : (category ? category.icon : '🧾');
    const title = tx.description || (tx instanceof TransferTransaction
      ? `Transferencia a ${targetAccount ? targetAccount.name : 'otra cuenta'}`
      : (category ? category.name : tx.getTypeLabel()));

    const accountLabel = account ? account.name : 'Cuenta eliminada';
    const sub = tx instanceof TransferTransaction
      ? `${accountLabel} → ${targetAccount ? targetAccount.name : '?'} · ${tx.date}`
      : `${accountLabel} · ${category ? category.name : tx.getTypeLabel()} · ${tx.date}`;

    const sign = tx instanceof IncomeTransaction ? '+' : tx instanceof ExpenseTransaction ? '-' : '';
    const pointsTag = tx.pointsEarned > 0
      ? `<div class="item-sub" style="color: var(--purple);">+${tx.pointsEarned.toLocaleString('es-CR', { maximumFractionDigits: 2 })} pts</div>`
      : '';

    return `
      <div class="list-item" data-tx-id="${this.escapeHTML(tx.id)}">
        <div class="item-left">
          <div class="item-avatar">${icon}</div>
          <div class="item-info">
            <div class="item-title">${this.escapeHTML(title)}</div>
            <div class="item-sub">${this.escapeHTML(sub)}</div>
          </div>
        </div>
        <div class="item-right">
          <div class="${tx.getAmountCssClass()}">${sign}${this.formatMoney(tx.amount, txCurrency)}</div>
          ${pointsTag}
        </div>
      </div>
    `;
  }

  renderEmpty(message) {
    return `<div class="empty-state">${this.escapeHTML(message)}</div>`;
  }
}
