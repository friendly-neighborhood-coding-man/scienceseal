import bs58 from "bs58";

export const utf8 = (s: string): Uint8Array => new TextEncoder().encode(s);
export const fromUtf8 = (b: Uint8Array): string => new TextDecoder("utf-8", { fatal: true }).decode(b);

export function toHex(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return s;
}
export function fromHex(h: string): Uint8Array {
  if (!/^([0-9a-f]{2})*$/.test(h)) throw new Error("invalid lowercase hex");
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}
export const toBase58 = (b: Uint8Array): string => bs58.encode(b);
export const fromBase58 = (s: string): Uint8Array => bs58.decode(s);

export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const len = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** 2-byte big-endian length prefix + bytes. Makes field boundaries unambiguous. */
export function lenPrefixed(b: Uint8Array): Uint8Array {
  if (b.length > 0xffff) throw new Error("field too long");
  return concatBytes(new Uint8Array([b.length >> 8, b.length & 0xff]), b);
}

export function randomBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
}

export function isBase58PublicKey(s: unknown): s is string {
  if (typeof s !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false;
  try {
    return fromBase58(s).length === 32;
  } catch {
    return false;
  }
}
export function isBase58Signature(s: unknown): s is string {
  if (typeof s !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(s)) return false;
  try {
    return fromBase58(s).length === 64;
  } catch {
    return false;
  }
}
