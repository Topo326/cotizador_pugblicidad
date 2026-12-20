import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const ALGORITHM_PREFIX = 'scrypt';
const SALT_BYTES = 16;
const KEY_LENGTH = 64;
const HEX_PATTERN = /^[0-9a-f]+$/i;

/**
 * Genera un hash seguro de contraseña usando `scrypt` con salt aleatorio de 16 bytes.
 * Formato persistido: `scrypt$<saltHex>$<hashHex>`.
 */
export function hashPassword(plain: string): string {
  const salt = randomBytes(SALT_BYTES);
  const derivedKey = scryptSync(plain, salt, KEY_LENGTH);
  return `${ALGORITHM_PREFIX}$${salt.toString('hex')}$${derivedKey.toString('hex')}`;
}

/**
 * Verifica una contraseña en texto plano contra el hash almacenado usando
 * comparación en tiempo constante (`timingSafeEqual`).
 * Valida formato y longitudes sin lanzar excepciones ante hashes malformados.
 */
export function verifyPassword(plain: string, stored: string): boolean {
  if (typeof plain !== 'string' || typeof stored !== 'string') {
    return false;
  }

  const parts = stored.split('$');
  if (parts.length !== 3) {
    return false;
  }

  const [algorithm, saltHex, hashHex] = parts;
  if (algorithm !== ALGORITHM_PREFIX || !saltHex || !hashHex) {
    return false;
  }

  if (
    saltHex.length !== SALT_BYTES * 2 ||
    hashHex.length !== KEY_LENGTH * 2 ||
    !HEX_PATTERN.test(saltHex) ||
    !HEX_PATTERN.test(hashHex)
  ) {
    return false;
  }

  try {
    const salt = Buffer.from(saltHex, 'hex');
    const expectedHash = Buffer.from(hashHex, 'hex');
    const derivedHash = scryptSync(plain, salt, expectedHash.length);

    if (derivedHash.length !== expectedHash.length) {
      return false;
    }

    return timingSafeEqual(derivedHash, expectedHash);
  } catch {
    return false;
  }
}
