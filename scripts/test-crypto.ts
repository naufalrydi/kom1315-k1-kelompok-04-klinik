import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { encrypt, decrypt } from '../src/lib/crypto';

// Baca file .env dengan aman (tahan spasi belakang & komentar)
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmedLine = line.trim();
    if (!trimmedLine || trimmedLine.startsWith('#')) continue;

    const eqIndex = trimmedLine.indexOf('=');
    if (eqIndex === -1) continue;

    const key = trimmedLine.slice(0, eqIndex).trim();
    let value = trimmedLine.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.indexOf('"', 1) !== -1) ||
      (value.startsWith("'") && value.indexOf("'", 1) !== -1)
    ) {
      const quote = value[0];
      value = value.slice(1, value.indexOf(quote, 1));
    } else {
      value = value.replace(/\s+#.*$/, '').trim();
    }

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

const sample = 'Pasien mengeluh demam tinggi 3 hari, diberikan Paracetamol 500mg.';

// 1. Uji enkripsi & format v1:<iv>:<ciphertext>:<tag>
const cipher1 = encrypt(sample);
assert.ok(cipher1.startsWith('v1:'), 'Format harus diawali v1:');
assert.strictEqual(cipher1.split(':').length, 4, 'Harus terdiri dari 4 bagian');

// 2. Uji dekripsi bolak-balik
const plain = decrypt(cipher1);
assert.strictEqual(plain, sample, 'Hasil dekripsi harus sama persis dengan teks asli');

// 3. Uji IV acak (teks sama harus menghasilkan ciphertext berbeda)
const cipher2 = encrypt(sample);
assert.notStrictEqual(cipher1, cipher2, 'IV harus acak di setiap enkripsi');

// 4. Uji tamper detection (ubah 1 karakter -> dekripsi wajib gagal)
const parts = cipher1.split(':');
parts[2] = (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1);
assert.throws(() => decrypt(parts.join(':')), 'Data yang dimodifikasi harus ditolak');

// 5. Uji data lama yang belum terenkripsi (seed lama tidak boleh bikin error)
assert.strictEqual(decrypt('Demam biasa'), 'Demam biasa');

console.log('SEMUA UNIT TEST AES-256-GCM LOLOS!');
console.log('Contoh ciphertext:', cipher1);