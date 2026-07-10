/**
 * Minimal SS58 helpers (prefix 42) without WASM crypto init.
 */
const ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function blake2b512(data: Uint8Array): Uint8Array {
  // Use Node crypto for blake2b
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHash } = require("crypto") as typeof import("crypto");
  return new Uint8Array(createHash("blake2b512").update(data).digest());
}

export function encodeAddress(publicKey: Uint8Array, prefix = 42): string {
  if (publicKey.length !== 32) {
    throw new Error("Public key must be 32 bytes");
  }
  const body = new Uint8Array(1 + publicKey.length);
  body[0] = prefix;
  body.set(publicKey, 1);
  const pre = new TextEncoder().encode("SS58PRE");
  const checksumInput = new Uint8Array(pre.length + body.length);
  checksumInput.set(pre);
  checksumInput.set(body, pre.length);
  const checksum = blake2b512(checksumInput).subarray(0, 2);
  const bytes = new Uint8Array(body.length + 2);
  bytes.set(body);
  bytes.set(checksum, body.length);

  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;

  // big-endian base58
  let hex = Buffer.from(bytes).toString("hex");
  let num = BigInt("0x" + hex);
  let out = "";
  while (num > 0n) {
    const rem = Number(num % 58n);
    num = num / 58n;
    out = ALPHABET[rem] + out;
  }
  return "1".repeat(zeros) + out;
}

export function decodeAddress(address: string): Uint8Array {
  let num = 0n;
  for (const ch of address) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error(`Invalid SS58 character: ${ch}`);
    num = num * 58n + BigInt(idx);
  }

  let hex = num.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  const decoded = Buffer.from(hex, "hex");

  let pad = 0;
  for (const ch of address) {
    if (ch === "1") pad++;
    else break;
  }
  const full = Buffer.concat([Buffer.alloc(pad), decoded]);

  // prefix (1 byte for 42) + 32 pubkey + 2 checksum
  if (full.length < 35) {
    throw new Error("Invalid SS58 address length");
  }
  const prefixLen = full.length - 34;
  return new Uint8Array(full.subarray(prefixLen, prefixLen + 32));
}

export function u8aToHex(value: Uint8Array): string {
  return "0x" + Buffer.from(value).toString("hex");
}
