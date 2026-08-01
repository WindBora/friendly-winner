export type OtpAlgorithm = "SHA-1" | "SHA-256" | "SHA-512";

export type OtpEntryInput = {
  name: string;
  issuer?: string;
  secret: string;
  algorithm: OtpAlgorithm;
  digits: number;
  period: number;
};

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function normalizeSecret(value: string): string {
  return value.trim().toUpperCase().replace(/[\s=-]/g, "");
}

export function decodeBase32(value: string): Uint8Array<ArrayBuffer> {
  const normalized = normalizeSecret(value);

  if (!normalized) {
    throw new Error("The secret is empty.");
  }

  if (!/^[A-Z2-7]+$/.test(normalized)) {
    throw new Error("Use a Base32 secret containing A–Z and 2–7.");
  }

  let buffer = 0;
  let bits = 0;
  const bytes: number[] = [];

  for (const character of normalized) {
    buffer = (buffer << 5) | BASE32_ALPHABET.indexOf(character);
    bits += 5;

    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >>> bits) & 0xff);
    }

    buffer &= (1 << bits) - 1;
  }

  if (bytes.length === 0) {
    throw new Error("The Base32 secret is too short.");
  }

  return new Uint8Array(bytes);
}

function parseAlgorithm(value: string | null): OtpAlgorithm {
  const normalized = (value ?? "SHA1").toUpperCase().replace(/[^A-Z0-9]/g, "");

  if (normalized === "SHA1") return "SHA-1";
  if (normalized === "SHA256") return "SHA-256";
  if (normalized === "SHA512") return "SHA-512";

  throw new Error("Unsupported OTP algorithm.");
}

function integerParameter(
  value: string | null,
  fallback: number,
  minimum: number,
  maximum: number,
  label: string
): number {
  if (value === null || value === "") return fallback;
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(label + " is outside the supported range.");
  }

  return parsed;
}

export function parseOtpInput(
  rawValue: string,
  fallbackName = ""
): OtpEntryInput {
  const value = rawValue.trim();

  if (!value.toLowerCase().startsWith("otpauth://")) {
    const secret = normalizeSecret(value);
    decodeBase32(secret);

    return {
      name: fallbackName.trim() || "Authenticator",
      secret,
      algorithm: "SHA-1",
      digits: 6,
      period: 30
    };
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("This otpauth URL is not valid.");
  }

  if (url.hostname.toLowerCase() !== "totp") {
    throw new Error("Only time-based (TOTP) otpauth URLs are supported.");
  }

  const rawSecret = url.searchParams.get("secret");
  if (!rawSecret) {
    throw new Error("The otpauth URL has no secret.");
  }

  const secret = normalizeSecret(rawSecret);
  decodeBase32(secret);

  let label = url.pathname.replace(/^\/+/, "");
  try {
    label = decodeURIComponent(label);
  } catch {
    throw new Error("The otpauth account label is not valid.");
  }

  const separator = label.indexOf(":");
  const issuerFromLabel = separator >= 0 ? label.slice(0, separator).trim() : "";
  const account = separator >= 0 ? label.slice(separator + 1).trim() : label.trim();
  const issuer = url.searchParams.get("issuer")?.trim() || issuerFromLabel;
  const digits = integerParameter(
    url.searchParams.get("digits"),
    6,
    6,
    8,
    "Digit count"
  );
  const period = integerParameter(
    url.searchParams.get("period"),
    30,
    5,
    300,
    "Time period"
  );

  return {
    name: fallbackName.trim() || account || issuer || "Authenticator",
    issuer: issuer || undefined,
    secret,
    algorithm: parseAlgorithm(url.searchParams.get("algorithm")),
    digits,
    period
  };
}

export async function generateTotp(
  entry: Pick<OtpEntryInput, "secret" | "algorithm" | "digits" | "period">,
  timestamp = Date.now()
): Promise<string> {
  const keyBytes = decodeBase32(entry.secret);
  const counter = Math.floor(timestamp / 1000 / entry.period);
  const counterBytes = new Uint8Array(8);
  let remainingCounter = BigInt(counter);

  for (let index = 7; index >= 0; index -= 1) {
    counterBytes[index] = Number(remainingCounter & 0xffn);
    remainingCounter >>= 8n;
  }

  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: entry.algorithm },
    false,
    ["sign"]
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, counterBytes)
  );
  const offset = signature[signature.length - 1] & 0x0f;
  const binary =
    ((signature[offset] & 0x7f) << 24) |
    ((signature[offset + 1] & 0xff) << 16) |
    ((signature[offset + 2] & 0xff) << 8) |
    (signature[offset + 3] & 0xff);
  const code = binary % 10 ** entry.digits;

  return code.toString().padStart(entry.digits, "0");
}

export function otpIdentity(
  entry: Pick<OtpEntryInput, "secret" | "algorithm" | "digits" | "period">
): string {
  return [
    entry.secret,
    entry.algorithm,
    entry.digits.toString(),
    entry.period.toString()
  ].join(":");
}
