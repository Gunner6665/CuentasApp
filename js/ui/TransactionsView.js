/**
 * Vista de libro diario / movimientos (Ingresos, Gastos y Transferencias).
 */
class TransactionsView extends BaseView {
  constructor(app) {
    super(app);
    this.filterType = 'all';
    this.searchTerm = '';
  }

  /** @override */
  render(state) {
    const monthTx = state.transactions
      .filter((t) => (t.date || '').startsWith(state.currentMonth))
      .filter((t) => this.filterType === 'all' || t.type === this.filterType)
      .filter((t) => {
        if (!this.searchTerm) return true;
        const q = this.searchTerm.toLowerCase();
        const cat = this.app.getCategoryById(t.categoryId);
        const acc = this.app.getAccountById(t.accountId);
        return (
          (t.description || '').toLowerCase().includes(q) ||
          (cat && cat.name.toLowerCase().includes(q)) ||
          (acc && acc.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

    const chips = [
      { id: 'all', label: 'Todos' },
      { id: 'expense', label: 'Gastos' },
      { id: 'income', label: 'Ingresos' },
      { id: 'transfer', label: 'Transferencias' }
    ];

    return `
      <section class="card">
        <div class="form-group" style="margin-bottom:10px;">
          <input type="search" id="txSearchInput" class="form-control"
            placeholder="Buscar por concepto, cuenta o categoría..."
            value="${this.escapeHTML(this.searchTerm)}" />
        </div>
        <div class="chips-row">
          ${chips.map((c) => `
            <button class="chip ${this.filterType === c.id ? 'active' : ''}" data-filter="${c.id}">
              ${c.label}
            </button>
          `).join('')}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Movimientos (${monthTx.length})</h2>
          <button class="section-action" id="newTxInlineBtn">+ Nuevo</button>
        </div>
        <div class="list-stack">
          ${monthTx.length
            ? monthTx.map((tx) => this.renderTransactionRow(tx)).join('')
            : this.renderEmpty('No hay movimientos que coincidan con este filtro.')}
        </div>
      </section>
    `;
  }

  /** @override */
  bindEvents(container) {
    const searchInput = container.querySelector('#txSearchInput');
    searchInput?.addEventListener('input', (e) => {
      this.searchTerm = e.target.value;
      this.app.renderCurrentView();
      const restored = document.querySelector('#txSearchInput');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(restored.value.length, restored.value.length);
      }
    });

    container.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filterType = btn.dataset.filter;
        this.app.renderCurrentView();
      });
    });

    container.querySelector('#newTxInlineBtn')?.addEventListener('click', () => {
      this.app.modals.openTransactionModal();
    });

    container.querySelectorAll('[data-tx-id]').forEach((el) => {
      el.addEventListener('click', () => this.app.modals.openTransactionModal(el.dataset.txId));
    });
  }
}
