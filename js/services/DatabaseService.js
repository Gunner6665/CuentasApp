/**
 * Servicio genérico de persistencia local usando IndexedDB.
 * Ofrece capacidad prácticamente ilimitada (dependiente del almacenamiento del dispositivo)
 * y reutiliza un único flujo CRUD para todas las tablas (object stores).
 */
class DatabaseService {
  constructor(dbName = 'CuentasAppDB', version = 2) {
    this.dbName = dbName;
    this.version = version;
    this.db = null;
    this.stores = ['accounts', 'transactions', 'categories', 'plans', 'settings'];
  }

  /**
   * Abre la base de datos, crea los almacenes si no existen y solicita almacenamiento persistente.
   * @returns {Promise<IDBDatabase>}
   */
  async init() {
    if (this.db) return this.db;

    await this.requestPersistence();

    this.db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        this.stores.forEach((storeName) => {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: 'id' });
          }
        });
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    return this.db;
  }

  /**
   * Solicita al navegador no borrar automáticamente la base de datos por falta de espacio.
   */
  async requestPersistence() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        await navigator.storage.persist();
      }
    } catch (_) {
      // Silencioso: algunos navegadores móviles no soportan esta API en contextos locales.
    }
  }

  /**
   * Estima el uso actual y la cuota disponible de almacenamiento local.
   * @returns {Promise<{usageMB: string, quotaMB: string}|null>}
   */
  async getStorageEstimate() {
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const { usage = 0, quota = 0 } = await navigator.storage.estimate();
        return {
          usageMB: (usage / (1024 * 1024)).toFixed(2),
          quotaMB: (quota / (1024 * 1024)).toFixed(0)
        };
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  /**
   * Ejecuta una operación genérica sobre un object store para evitar código repetido.
   * @private
   */
  _runStore(storeName, mode, operation) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const request = operation(store);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /** @returns {Promise<Object[]>} */
  getAll(storeName) {
    return this._runStore(storeName, 'readonly', (store) => store.getAll());
  }

  /** @returns {Promise<Object|undefined>} */
  getById(storeName, id) {
    return this._runStore(storeName, 'readonly', (store) => store.get(id));
  }

  /** Guarda o actualiza un registro (acepta instancias BaseEntity o JSON plano). */
  put(storeName, item) {
    const payload = typeof item.toJSON === 'function' ? item.toJSON() : item;
    return this._runStore(storeName, 'readwrite', (store) => store.put(payload));
  }

  /** Guarda múltiples registros en una sola transacción atómica. */
  putMany(storeName, items) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      items.forEach((item) => {
        const payload = typeof item.toJSON === 'function' ? item.toJSON() : item;
        store.put(payload);
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  /** Elimina un registro por su ID. */
  delete(storeName, id) {
    return this._runStore(storeName, 'readwrite', (store) => store.delete(id));
  }

  /** Limpia todos los registros de una tabla. */
  clear(storeName) {
    return this._runStore(storeName, 'readwrite', (store) => store.clear());
  }

  /**
   * Exporta toda la base de datos en un único objeto estructurado.
   * @returns {Promise<Object>}
   */
  async exportAll() {
    const [accounts, transactions, categories, plans, settings] = await Promise.all([
      this.getAll('accounts'),
      this.getAll('transactions'),
      this.getAll('categories'),
      this.getAll('plans'),
      this.getAll('settings')
    ]);
    return { accounts, transactions, categories, plans, settings };
  }

  /**
   * Reemplaza toda la base de datos de manera ordenada a partir de un respaldo validado.
   * @param {Object} data
   */
  async replaceAll(data) {
    for (const storeName of this.stores) {
      await this.clear(storeName);
      const rows = Array.isArray(data[storeName]) ? data[storeName] : [];
      if (rows.length > 0) {
        await this.putMany(storeName, rows);
      }
    }
  }
}
