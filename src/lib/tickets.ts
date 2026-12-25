import crypto from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // بدون I, O, 0, 1

export function generateTrackingCode(): string {
  let s = "";
  for (let i = 0; i < 10; i++) s += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return s;
}

function qrSecret(): string {
  return (
    process.env.QR_SECRET ??
    crypto.createHash("sha256").update(`cp-qr:${process.env.DATABASE_URL ?? ""}`).digest("hex")
  );
}

function mac(code: string): string {
  return crypto.createHmac("sha256", qrSecret()).update(`cp1.${code}`).digest("hex").slice(0, 16);
}

export function signQr(trackingCode: string): string {
  return `cp1.${trackingCode}.${mac(trackingCode)}`;
}

export function verifyQr(payload: string): { valid: boolean; trackingCode?: string } {
  const parts = payload.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "cp1" || !/^[A-Z2-9]{10}$/.test(parts[1])) return { valid: false };
  const expected = Buffer.from(mac(parts[1]));
  const given = Buffer.from(parts[2]);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return { valid: false };
  return { valid: true, trackingCode: parts[1] };
}
