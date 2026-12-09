/**
 * Servicio encargado de exportar e importar respaldos completos de la base de datos local.
 * Soporta respaldos en JSON plano o cifrados con contraseña.
 */
class BackupService {
  /**
   * @param {DatabaseService} db
   */
  constructor(db) {
    this.db = db;
  }

  /**
   * Genera y descarga un archivo `.json` con toda la información del usuario.
   * @param {string} [password=''] - Si se indica, cifra el respaldo con AES-GCM.
   */
  async exportBackup(password = '') {
    const rawData = await this.db.exportAll();
    const backupEnvelope = {
      app: 'CuentasApp',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      data: rawData
    };

    let outputObject = backupEnvelope;
    if (password && password.trim().length > 0) {
      outputObject = {
        app: 'CuentasApp',
        schemaVersion: 1,
        exportedAt: backupEnvelope.exportedAt,
        ...(await SecurityService.encryptText(JSON.stringify(rawData), password.trim()))
      };
    }

    const blob = new Blob([JSON.stringify(outputObject, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const suffix = password ? 'cifrado' : 'respaldo';

    const link = document.createElement('a');
    link.href = url;
    link.download = `cuentasapp-${suffix}-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    return {
      accounts: rawData.accounts.length,
      transactions: rawData.transactions.length,
      categories: rawData.categories.length,
      plans: (rawData.plans || []).length,
      encrypted: Boolean(password)
    };
  }

  /**
   * Lee y valida un archivo de respaldo, descifrándolo si es necesario, y restaura la BD.
   * @param {string} fileContent
   * @param {Function} [requestPassword] - Callback async que pide la contraseña si el archivo está cifrado.
   * @returns {Promise<Object>} Resumen de registros restaurados.
   */
  async restoreFromText(fileContent, requestPassword) {
    let parsed;
    try {
      parsed = JSON.parse(fileContent);
    } catch (_) {
      throw new Error('El archivo no tiene un formato JSON válido.');
    }

    if (!parsed || parsed.app !== 'CuentasApp') {
      throw new Error('Este archivo no corresponde a un respaldo de CuentasApp.');
    }

    let data = parsed.data;
    if (parsed.encrypted) {
      const password = requestPassword ? await requestPassword() : '';
      if (!password) {
        throw new Error('Se requiere contraseña para descifrar este respaldo.');
      }
      try {
        const plainJson = await SecurityService.decryptText(parsed, password);
        data = JSON.parse(plainJson);
      } catch (_) {
        throw new Error('Contraseña incorrecta o archivo dañado.');
      }
    }

    if (!data || !Array.isArray(data.accounts) || !Array.isArray(data.transactions) || !Array.isArray(data.categories)) {
      throw new Error('La estructura del respaldo está incompleta.');
    }

    await this.db.replaceAll(data);
    return {
      accounts: data.accounts.length,
      transactions: data.transactions.length,
      categories: data.categories.length,
      plans: (data.plans || []).length
    };
  }
}
