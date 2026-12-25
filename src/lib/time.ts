/** ایران از ۱۴۰۱ ساعت تابستانی ندارد؛ آفست ثابت +03:30 */
export const TEHRAN_OFFSET_MIN = 210;
export const TZ = "Asia/Tehran";

export function tehranToUtc(y: number, m: number, d: number, hh = 0, mm = 0): Date {
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - TEHRAN_OFFSET_MIN * 60_000);
}

export function tehranNowParts(now = new Date()) {
  const t = new Date(now.getTime() + TEHRAN_OFFSET_MIN * 60_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), hh: t.getUTCHours(), dow: t.getUTCDay() };
}

export function tehranDayRange(dateStr: string): { from: Date; to: Date } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return null;
  const from = tehranToUtc(Number(m[1]), Number(m[2]), Number(m[3]));
  return { from, to: new Date(from.getTime() + 86_400_000) };
}

export function isoDateTehran(date: Date): string {
  const p = tehranNowParts(date);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}
