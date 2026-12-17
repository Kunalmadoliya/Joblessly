import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { env } from "./env";

// AES-256-GCM for secrets we keep outside Better Auth (cached access tokens in Redis).
// Output: "v1." + base64url(iv | tag | ciphertext). GCM's tag makes tampering fail loudly.

const VERSION = "v1.";
const IV_BYTES = 12;
const TAG_BYTES = 16;

export function deriveKey(secret: string, purpose: string): Buffer {
  return Buffer.from(hkdfSync("sha256", secret, "joblessly", purpose, 32));
}

let cachedKey: Buffer | undefined;
function key(): Buffer {
  if (cachedKey) return cachedKey;
  const configured = env().TOKEN_ENCRYPTION_KEY;
  if (configured) {
    const k = Buffer.from(configured, "base64");
    if (k.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes, base64 encoded.");
    cachedKey = k;
  } else {
    cachedKey = deriveKey(env().BETTER_AUTH_SECRET, "token-cache");
  }
  return cachedKey;
}

export function encryptWith(k: Buffer, plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return VERSION + Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64url");
}

/** Throws if the data was altered, encrypted with another key, or isn't ours. */
export function decryptWith(k: Buffer, payload: string): string {
  if (!payload.startsWith(VERSION)) throw new Error("Unknown encrypted format.");
  const raw = Buffer.from(payload.slice(VERSION.length), "base64url");
  if (raw.length < IV_BYTES + TAG_BYTES) throw new Error("Encrypted data is too short.");
  const decipher = createDecipheriv("aes-256-gcm", k, raw.subarray(0, IV_BYTES));
  decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
}

export const encrypt = (plaintext: string) => encryptWith(key(), plaintext);
export const decrypt = (payload: string) => decryptWith(key(), payload);
