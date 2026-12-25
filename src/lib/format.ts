const TZ = "Asia/Tehran";

const nf = new Intl.NumberFormat("fa-IR");
export const faNum = (n: number) => nf.format(n);
export const formatToman = (n: number) => `${nf.format(n)} تومان`;

const dateFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: TZ, year: "numeric", month: "long", day: "numeric" });
const dayFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const shortFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("fa-IR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });

export const formatJalaliDate = (d: string | Date) => dateFmt.format(new Date(d));
export const formatJalaliDay = (d: string | Date) => dayFmt.format(new Date(d));
export const formatJalaliShort = (d: string | Date) => shortFmt.format(new Date(d));
export const formatTime = (d: string | Date) => timeFmt.format(new Date(d));
export const formatJalaliDateTime = (d: string | Date) => `${formatJalaliDate(d)} - ${formatTime(d)}`;

export function formatDuration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${faNum(h)} ساعت${m ? ` و ${faNum(m)} دقیقه` : ""}` : `${faNum(m)} دقیقه`;
}

/** تاریخ YYYY-MM-DD به وقت تهران */
export function tehranISODate(d: Date): string {
  const t = new Date(d.getTime() + 210 * 60_000);
  return t.toISOString().slice(0, 10);
}

export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** تاریخ ISO (روز) به Date در ظهر تهران برای نمایش شمسی */
export function isoDayToDate(iso: string): Date {
  return new Date(`${iso}T09:00:00Z`);
}

export const STATUS_FA: Record<string, string> = {
  PENDING: "در انتظار پرداخت",
  PAID: "پرداخت‌شده",
  CANCELLED: "لغو شده",
  EXPIRED: "منقضی",
};
