/**
 * Representa una cuenta de gastos o categoría de ingresos/presupuesto.
 */
class Category extends BaseEntity {
  /**
   * @param {Object} data
   */
  constructor(data = {}) {
    super(data);
    this.name = (data.name || '').trim();
    this.type = data.type === 'income' ? 'income' : 'expense'; // 'expense' | 'income'
    this.icon = data.icon || (this.type === 'income' ? '💰' : '🧾');
    this.color = data.color || (this.type === 'income' ? '#10b981' : '#f59e0b');
    // Límite mensual para control de gastos (0 = sin presupuesto asignado)
    this.monthlyBudget = Math.max(0, Number(data.monthlyBudget) || 0);
  }

  /**
   * Reconstruye la instancia desde datos planos.
   * @param {Object} data
   * @returns {Category}
   */
  static fromJSON(data) {
    return data ? new Category(data) : null;
  }

  /**
   * Categorías iniciales estilo BlueCoins para que el usuario empiece de inmediato.
   * @returns {Category[]}
   */
  static getDefaults() {
    const items = [
      { id: 'cat_food', name: 'Alimentación', type: 'expense', icon: '🍔', color: '#f97316', monthlyBudget: 0 },
      { id: 'cat_home', name: 'Hogar y Servicios', type: 'expense', icon: '🏠', color: '#3b82f6', monthlyBudget: 0 },
      { id: 'cat_transport', name: 'Transporte', type: 'expense', icon: '🚗', color: '#06b6d4', monthlyBudget: 0 },
      { id: 'cat_health', name: 'Salud', type: 'expense', icon: '💊', color: '#ef4444', monthlyBudget: 0 },
      { id: 'cat_leisure', name: 'Ocio y Compras', type: 'expense', icon: '🛍️', color: '#ec4899', monthlyBudget: 0 },
      { id: 'cat_subscriptions', name: 'Suscripciones', type: 'expense', icon: '📱', color: '#8b5cf6', monthlyBudget: 0 },
      { id: 'cat_salary', name: 'Salario / Ingreso', type: 'income', icon: '💼', color: '#10b981', monthlyBudget: 0 },
      { id: 'cat_other_in', name: 'Otros Ingresos', type: 'income', icon: '🎁', color: '#14b8a6', monthlyBudget: 0 }
    ];
    return items.map((item) => new Category(item));
  }
}
