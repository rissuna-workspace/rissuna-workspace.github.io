// Encryption helpers (Web Crypto, built into Safari/Chrome — no libraries).
// AES-256-GCM, key derived from your passcode with PBKDF2-SHA256.
// GCM is authenticated: a wrong passcode or tampered data fails to decrypt.

const ITERATIONS = 310000;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

export function toB64(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export async function deriveKey(passcode, salt, iterations = ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passcode), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptBytes(key, bytes) {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return { iv, ct: new Uint8Array(ct) };
}
export async function decryptBytes(key, iv, ct) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
}

/** Encrypt a JS value into a self-describing envelope (with its own salt) using a passphrase. */
export async function sealWithPassphrase(passphrase, value) {
  const salt = randomBytes(16);
  const key = await deriveKey(passphrase, salt);
  const { iv, ct } = await encryptBytes(key, enc.encode(JSON.stringify(value)));
  return { alg: 'AES-GCM-256/PBKDF2-SHA256', iter: ITERATIONS, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) };
}
/** Throws if the passphrase is wrong. */
export async function openWithPassphrase(passphrase, env) {
  const key = await deriveKey(passphrase, fromB64(env.salt), env.iter || ITERATIONS);
  return JSON.parse(dec.decode(await decryptBytes(key, fromB64(env.iv), fromB64(env.ct))));
}

export async function encryptJSON(key, value) {
  const { iv, ct } = await encryptBytes(key, enc.encode(JSON.stringify(value)));
  return { iv: toB64(iv), ct: toB64(ct) };
}
export async function decryptJSON(key, { iv, ct }) {
  return JSON.parse(dec.decode(await decryptBytes(key, fromB64(iv), fromB64(ct))));
}
