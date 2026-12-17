import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptWith, deriveKey, encryptWith } from "@/lib/crypto";

const key = randomBytes(32);

describe("AES-256-GCM token encryption", () => {
  it("round-trips text, including non-ASCII", () => {
    const secret = "ya29.a0Af-token_with.symbols/+= और हिंदी";
    expect(decryptWith(key, encryptWith(key, secret))).toBe(secret);
  });

  it("uses a fresh IV each time, so equal inputs don't produce equal outputs", () => {
    expect(encryptWith(key, "same")).not.toBe(encryptWith(key, "same"));
  });

  it("never contains the plaintext", () => {
    expect(encryptWith(key, "ya29.secret-token")).not.toContain("secret-token");
  });

  it("rejects data that was tampered with", () => {
    const enc = encryptWith(key, "ya29.token");
    const raw = Buffer.from(enc.slice(3), "base64url");
    raw[raw.length - 1] ^= 1;
    expect(() => decryptWith(key, "v1." + raw.toString("base64url"))).toThrow();
  });

  it("rejects data encrypted with another key", () => {
    expect(() => decryptWith(randomBytes(32), encryptWith(key, "ya29.token"))).toThrow();
  });

  it("rejects unknown formats and truncated data", () => {
    expect(() => decryptWith(key, "plain-token")).toThrow("Unknown encrypted format.");
    expect(() => decryptWith(key, "v1.abc")).toThrow();
  });

  it("derives a stable 32-byte key per purpose", () => {
    expect(deriveKey("s".repeat(40), "token-cache")).toEqual(deriveKey("s".repeat(40), "token-cache"));
    expect(deriveKey("s".repeat(40), "token-cache")).not.toEqual(deriveKey("s".repeat(40), "other"));
    expect(deriveKey("s".repeat(40), "token-cache")).toHaveLength(32);
  });
});
