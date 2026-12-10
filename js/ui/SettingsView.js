/**
 * Vista de Ajustes: Colones/Dólares, Tipo de cambio, Temas Día/Noche, Colores,
 * Instalación móvil (PWA Offline), Seguridad por PIN y Respaldos.
 */
class SettingsView extends BaseView {
  /** @override */
  render(state) {
    const hasPin = Boolean(state.settings.pinHash);
    const currentTheme = state.settings.theme || 'light';
    const currentAccent = state.settings.accentColor || '#1d4ed8';
    const storageInfo = state.storageEstimate
      ? `${state.storageEstimate.usageMB} MB usados de ~${state.storageEstimate.quotaMB} MB disponibles`
      : 'Almacenamiento local IndexedDB activo';

    const swatches = ['#1d4ed8', '#059669', '#4f46e5', '#7c3aed', '#e11d48', '#d97706', '#0d9488'];

    return `
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🇨🇷 Monedas y Tipo de Cambio</h2>
        </div>
        <div class="form-row">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="currencySelect">Moneda principal</label>
            <select id="currencySelect" class="form-control">
              <option value="CRC" ${state.settings.currency === 'CRC' ? 'selected' : ''}>₡ Colones (CRC)</option>
              <option value="USD" ${state.settings.currency === 'USD' ? 'selected' : ''}>$ Dólares (USD)</option>
            </select>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="exchangeRateInput">Tipo cambio (₡ / $1)</label>
            <input type="number" min="1" step="0.5" inputmode="decimal" id="exchangeRateInput" class="form-control"
              value="${state.settings.exchangeRate || 510}" />
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🎨 Apariencia y Colores</h2>
        </div>
        <div class="chips-row" style="margin-bottom:12px;">
          <button class="chip ${currentTheme === 'light' ? 'active' : ''}" data-theme-pick="light">☀️ Tema Diurno</button>
          <button class="chip ${currentTheme === 'dark' ? 'active' : ''}" data-theme-pick="dark">🌙 Tema Nocturno</button>
        </div>
        <div class="form-label">Color principal de la app</div>
        <div class="color-swatches">
          ${swatches.map((hex) => `
            <button type="button" class="swatch ${currentAccent.toLowerCase() === hex ? 'active' : ''}"
              style="background:${hex};" data-accent-pick="${hex}" aria-label="Color ${hex}"></button>
          `).join('')}
          <input type="color" id="customAccentInput" value="${currentAccent}"
            style="width:34px; height:34px; border:none; padding:0; background:none; cursor:pointer;" title="Color personalizado" />
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📱 Instalar en Celular (Modo Offline)</h2>
          <span class="badge badge-success">PWA Lista</span>
        </div>
        <p class="item-sub" style="margin-top:0;">
          Funciona sin conexión a internet guardando todo localmente en tu teléfono.
          ${this.app.deferredInstallPrompt
            ? 'Toca el botón de abajo para instalarla como app nativa.'
            : 'En Android (Chrome): menú ⋮ → "Instalar aplicación". En iPhone (Safari): Compartir → "Agregar a inicio".'}
        </p>
        ${this.app.deferredInstallPrompt
          ? '<button class="btn btn-primary btn-block" id="installPwaBtn">📲 Instalar CuentasApp en este dispositivo</button>'
          : ''}
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🔐 Seguridad (PIN)</h2>
          <span class="badge ${hasPin ? 'badge-success' : 'badge-warning'}">
            ${hasPin ? 'PIN Activo' : 'Sin PIN'}
          </span>
        </div>
        <div class="btn-row" style="margin-top:0;">
          <button class="btn btn-primary" style="flex:1;" id="setupPinBtn">
            ${hasPin ? 'Cambiar PIN' : 'Configurar PIN'}
          </button>
          ${hasPin ? '<button class="btn btn-danger" id="removePinBtn">Quitar PIN</button>' : ''}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">💾 Respaldo y Restauración</h2>
        </div>
        <div class="list-stack">
          <button class="btn btn-primary btn-block" id="exportPlainBtn">⬇️ Descargar Respaldo (.json)</button>
          <button class="btn btn-secondary btn-block" id="exportEncryptedBtn">🛡️ Descargar Respaldo Cifrado</button>
          <label class="btn btn-secondary btn-block" for="restoreFileInput" style="cursor:pointer;">
            ⬆️ Restaurar desde Archivo
          </label>
          <input type="file" id="restoreFileInput" accept=".json,application/json" class="hidden" />
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🧾 Categorías y Base Local</h2>
        </div>
        <p class="item-sub" style="margin:0 0 10px;">Versión v4 · ${this.escapeHTML(storageInfo)}</p>
        <div class="list-stack">
          <button class="btn btn-secondary btn-block" id="openCategoriesSettingsBtn">
            Administrar Cuentas de Gastos e Ingresos
          </button>
          <button class="btn btn-secondary btn-block" id="refreshCacheBtn">
            🔄 Actualizar aplicación (limpiar caché)
          </button>
          <button class="btn btn-danger btn-block" id="resetDemoBtn">Restablecer datos de fábrica</button>
        </div>
      </section>
    `;
  }

  /** @override */
  bindEvents(container) {
    container.querySelector('#currencySelect')?.addEventListener('change', (e) => {
      this.app.updateSetting('currency', e.target.value);
    });

    container.querySelector('#exchangeRateInput')?.addEventListener('change', (e) => {
      const val = Math.max(1, parseFloat(e.target.value) || 510);
      this.app.updateSetting('exchangeRate', val);
    });

    container.querySelectorAll('[data-theme-pick]').forEach((btn) => {
      btn.addEventListener('click', () => this.app.setTheme(btn.dataset.themePick));
    });

    container.querySelectorAll('[data-accent-pick]').forEach((btn) => {
      btn.addEventListener('click', () => this.app.setAccentColor(btn.dataset.accentPick));
    });

    container.querySelector('#customAccentInput')?.addEventListener('change', (e) => {
      this.app.setAccentColor(e.target.value);
    });

    container.querySelector('#installPwaBtn')?.addEventListener('click', () => {
      this.app.promptInstallPwa();
    });

    container.querySelector('#setupPinBtn')?.addEventListener('click', () => this.app.modals.openPinSetupModal());
    container.querySelector('#removePinBtn')?.addEventListener('click', () => this.app.removePin());
    container.querySelector('#exportPlainBtn')?.addEventListener('click', () => this.app.exportBackup(false));
    container.querySelector('#exportEncryptedBtn')?.addEventListener('click', () => this.app.exportBackup(true));

    container.querySelector('#restoreFileInput')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this.app.restoreBackupFile(file);
      e.target.value = '';
    });

    container.querySelector('#openCategoriesSettingsBtn')?.addEventListener('click', () => {
      this.app.modals.openCategoriesModal();
    });

    container.querySelector('#refreshCacheBtn')?.addEventListener('click', () => {
      this.app.refreshAppCache();
    });

    container.querySelector('#resetDemoBtn')?.addEventListener('click', () => {
      this.app.confirmFactoryReset();
    });
  }
}
