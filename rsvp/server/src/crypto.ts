// Cryptography for the RSVP server, on audited pure-JS primitives (@noble) so Apps Script and Node behave the same.

import { gcm } from "@noble/ciphers/aes.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import type { Random } from "./ports.ts";

/** UTF-8 without TextEncoder/TextDecoder, which Apps Script does not provide. */
export function utf8ToBytes(text: string) {
  const binary = unescape(encodeURIComponent(text));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function bytesToUtf8(bytes: Uint8Array) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return decodeURIComponent(escape(binary));
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export function toBase64Url(bytes: Uint8Array) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64[n & 63];
  }
  return out;
}

export function fromBase64Url(text: string) {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) throw new Error("bad base64url");
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let bits = 0;
  let acc = 0;
  let j = 0;
  for (const ch of text) {
    acc = (acc << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[j++] = (acc >> bits) & 255;
    }
  }
  return out;
}

export const hmacHex = (key: Uint8Array, message: string) => bytesToHex(hmac(sha256, key, utf8ToBytes(message)));

/** A purpose-bound key from the server secret, so one secret never serves two uses directly. */
export const subKey = (secret: Uint8Array, purpose: string) => hmac(sha256, secret, utf8ToBytes(`rsvp-key:${purpose}`));

/** Compares two equal-length strings without stopping at the first difference. */
export function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Six digits, zero-padded, uniform: 32-bit draws above the largest multiple of a million are thrown away. */
export function otpCode(random: Random) {
  for (;;) {
    const b = random.bytes(4);
    const n = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
    if (n < 4_294_000_000) return String(n % 1_000_000).padStart(6, "0");
  }
}

/** A random URL-safe token; 32 bytes (256 bits) unless asked otherwise. */
export const randomToken = (random: Random, bytes = 32) => toBase64Url(random.bytes(bytes));

/**
 * Encrypts one sensitive field with AES-256-GCM. The invitation id and field name are bound in as associated
 * data, so a value copied into another guest's row or another column will not decrypt.
 */
export function sealField(key: Uint8Array, random: Random, plaintext: string, invitationId: string, field: string) {
  const nonce = random.bytes(12);
  const aad = utf8ToBytes(`${invitationId}|${field}`);
  const ct = gcm(key, nonce, aad).encrypt(utf8ToBytes(plaintext));
  return `v1.${toBase64Url(nonce)}.${toBase64Url(ct)}`;
}

export function openField(key: Uint8Array, sealed: string, invitationId: string, field: string) {
  const [version, nonce, ct] = sealed.split(".");
  if (version !== "v1" || !nonce || !ct) throw new Error("bad sealed field");
  const aad = utf8ToBytes(`${invitationId}|${field}`);
  return bytesToUtf8(gcm(key, fromBase64Url(nonce), aad).decrypt(fromBase64Url(ct)));
}

/** FIELD_ENCRYPTION_KEY: 64 hex characters (32 bytes). */
export function parseFieldKey(hex: string) {
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error("FIELD_ENCRYPTION_KEY must be 64 hex characters");
  return hexToBytes(hex.toLowerCase());
}
