/**
 * Servicio de seguridad local.
 * Gestiona el bloqueo por PIN (con hash SHA-256) y el cifrado opcional AES-GCM para respaldos.
 */
class SecurityService {
  /**
   * Verifica si Web Crypto API está disponible (HTTPS, localhost o file:// moderno).
   * @returns {boolean}
   */
  static hasWebCrypto() {
    return typeof window !== 'undefined' && Boolean(window.crypto && window.crypto.subtle);
  }

  /**
   * Genera un hash seguro de una cadena (PIN o contraseña).
   * Incluye respaldo determinístico simple para pruebas en HTTP local sin HTTPS.
   * @param {string} secret
   * @param {string} salt
   * @returns {Promise<string>}
   */
  static async hashSecret(secret, salt = 'cuentasapp_v1') {
    const input = `${salt}:${String(secret)}`;
    if (SecurityService.hasWebCrypto()) {
      const data = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    // Respaldo liviano cuando se prueba por IP local HTTP en el celular
    let hash = 2166136261;
    for (let i = 0; i < input.length; i += 1) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `fnv_${(hash >>> 0).toString(16)}`;
  }

  /**
   * Deriva una clave AES-GCM desde una contraseña usando PBKDF2.
   * @private
   */
  static async _deriveKey(password, saltBytes) {
    const baseKey = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: 100000,
        hash: 'SHA-256'
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  /**
   * Cifra un texto JSON usando AES-GCM con contraseña del usuario.
   * @param {string} plainText
   * @param {string} password
   * @returns {Promise<Object>}
   */
  static async encryptText(plainText, password) {
    if (!SecurityService.hasWebCrypto()) {
      throw new Error('El cifrado AES requiere abrir la app en HTTPS o localhost.');
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await SecurityService._deriveKey(password, salt);
    const cipherBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(plainText)
    );

    return {
      encrypted: true,
      algorithm: 'AES-GCM-PBKDF2',
      salt: SecurityService._toBase64(salt),
      iv: SecurityService._toBase64(iv),
      payload: SecurityService._toBase64(new Uint8Array(cipherBuffer))
    };
  }

  /**
   * Descifra un respaldo cifrado con `encryptText`.
   * @param {Object} envelope
   * @param {string} password
   * @returns {Promise<string>}
   */
  static async decryptText(envelope, password) {
    if (!SecurityService.hasWebCrypto()) {
      throw new Error('El descifrado AES requiere abrir la app en HTTPS o localhost.');
    }
    const salt = SecurityService._fromBase64(envelope.salt);
    const iv = SecurityService._fromBase64(envelope.iv);
    const payload = SecurityService._fromBase64(envelope.payload);
    const key = await SecurityService._deriveKey(password, salt);

    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      payload
    );
    return new TextDecoder().decode(plainBuffer);
  }

  /** @private */
  static _toBase64(bytes) {
    let binary = '';
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary);
  }

  /** @private */
  static _fromBase64(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
}
