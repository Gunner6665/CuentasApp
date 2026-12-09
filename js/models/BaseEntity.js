/**
 * Clase base abstracta para todas las entidades del dominio.
 * Centraliza identificadores únicos, marcas de tiempo y serialización.
 */
class BaseEntity {
  /**
   * @param {Object} data - Propiedades iniciales de la entidad.
   */
  constructor(data = {}) {
    this.id = data.id || BaseEntity.generateId();
    this.createdAt = data.createdAt || new Date().toISOString();
    this.updatedAt = data.updatedAt || this.createdAt;
  }

  /**
   * Genera un identificador único legible y libre de colisiones.
   * @returns {string}
   */
  static generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  /**
   * Actualiza la marca de tiempo de modificación.
   */
  touch() {
    this.updatedAt = new Date().toISOString();
  }

  /**
   * Convierte la instancia en un objeto plano listo para IndexedDB / JSON.
   * @returns {Object}
   */
  toJSON() {
    return { ...this };
  }
}
