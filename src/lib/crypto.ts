import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 12 byte acak per operasi
const VERSION_PREFIX = 'v1';

function getEncryptionKey(): Buffer {
    const rawKey = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (!rawKey) {
    throw new Error('DATA_ENCRYPTION_KEY belum diatur di file .env');
  }

  // Mendukung kunci 32-byte format hex (64 karakter) atau base64
  const keyBuffer =
    rawKey.length === 64 && /^[0-9a-fA-F]+$/.test(rawKey)
      ? Buffer.from(rawKey, 'hex')
      : Buffer.from(rawKey, 'base64');

  if (keyBuffer.length !== 32) {
    throw new Error('DATA_ENCRYPTION_KEY harus tepat 32 byte untuk AES-256-GCM');
  }

  return keyBuffer;
}

export function encrypt(plaintext: string): string {
  if (!plaintext) return plaintext;
  // Cegah enkripsi ganda jika data sudah berformat v1:
  if (plaintext.startsWith(`${VERSION_PREFIX}:`)) return plaintext;

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag(); // 16 byte Auth Tag

  return `${VERSION_PREFIX}:${iv.toString('base64')}:${encrypted.toString('base64')}:${authTag.toString('base64')}`;
}

export function decrypt(ciphertext: string): string {
  if (!ciphertext) return ciphertext;
  // Jika data lama dari seed belum terenkripsi, tampilkan apa adanya
  if (!ciphertext.startsWith(`${VERSION_PREFIX}:`)) return ciphertext;

  const parts = ciphertext.split(':');
  if (parts.length !== 4) {
    throw new Error('Format ciphertext tidak valid');
  }

  const [, ivB64, dataB64, tagB64] = parts;
  const key = getEncryptionKey();
  const iv = Buffer.from(ivB64, 'base64');
  const encryptedData = Buffer.from(dataB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(encryptedData),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}