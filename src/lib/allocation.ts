/**
 * الگوریتم جای‌دهی گروهی (منبع حقیقت واحد؛ فقط سرور آن را اجرا می‌کند).
 * این ماژول خالص است و به دیتابیس وابسته نیست تا کاملاً قابل تست باشد.
 */
export type SeatClass = "NORMAL" | "WOMEN" | "VIP" | "DISABLED";
export type Gender = "WOMAN" | "MAN";

export const MAX_TICKETS = 50;

export interface AllocSeat {
  id: number;
  rowIndex: number;
  colIndex: number;
  seatNumber: number;
  type: SeatClass;
  isActive: boolean;
  /** آزاد بودن در سانس (FREE یا HOLD منقضی‌شده) */
  free: boolean;
}

export class AllocationError extends Error {
  constructor(
    public code:
      | "VALIDATION"
      | "SEAT_UNAVAILABLE"
      | "ANCHOR_NOT_ALLOWED"
      | "CAPACITY_INSUFFICIENT"
      | "PINK_LIMIT"
      | "SELECTION_COUNT",
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export interface AllocationResult {
  seats: { seatId: number; gender: Gender }[];
  women: number;
  men: number;
  rowSummary: { rowIndex: number; count: number }[];
  warnings: string[];
}

export type FillStrategy = "anchor_distance" | "column_asc";

export function validateCounts(women: number, men: number) {
  if (!Number.isInteger(women) || !Number.isInteger(men) || women < 0 || men < 0) {
    throw new AllocationError("VALIDATION", "تعداد خانم و آقا باید عدد صحیح و غیرمنفی باشد");
  }
  const n = women + men;
  if (n < 1 || n > MAX_TICKETS) {
    throw new AllocationError("VALIDATION", `تعداد بلیت باید بین ۱ تا ${MAX_TICKETS} باشد`, { total: n });
  }
}

const isPink = (s: { type: SeatClass }) => s.type === "WOMEN";
const isUsable = (s: AllocSeat) => s.isActive && s.type !== "DISABLED" && s.free;

type GenderSeat = { id: number; type: SeatClass; rowIndex?: number; colIndex?: number };

/**
 * تخصیص نهایی جنسیت (بند ۵.۲): ابتدا صورتی‌ها، سپس خانم‌های باقی‌مانده روی صندلی‌های عادی «به‌ترتیب»
 * (ردیف و ستون صعودی؛ مستقل از ترتیب ورودی تا پیشنهاد، Hold و رزرو نهایی همیشه یکسان باشند)، مابقی مرد.
 */
export function assignGenders(selected: GenderSeat[], women: number): Map<number, Gender> {
  const out = new Map<number, Gender>();
  let remaining = women;
  for (const s of selected) {
    if (isPink(s)) {
      out.set(s.id, "WOMAN");
      remaining--;
    }
  }
  const normals = selected
    .filter((s) => !isPink(s))
    .sort((a, b) => (a.rowIndex ?? 0) - (b.rowIndex ?? 0) || (a.colIndex ?? 0) - (b.colIndex ?? 0) || a.id - b.id);
  for (const s of normals) {
    if (remaining > 0) {
      out.set(s.id, "WOMAN");
      remaining--;
    } else {
      out.set(s.id, "MAN");
    }
  }
  return out;
}

/** اعتبارسنجی انتخاب دستی */
export function validateManualSelection(selected: { id: number; type: SeatClass }[], women: number, men: number) {
  validateCounts(women, men);
  const n = women + men;
  if (new Set(selected.map((s) => s.id)).size !== selected.length) {
    throw new AllocationError("VALIDATION", "صندلی تکراری انتخاب شده است");
  }
  if (selected.length !== n) {
    throw new AllocationError("SELECTION_COUNT", `باید دقیقاً ${n} صندلی انتخاب کنید`, {
      expected: n,
      actual: selected.length,
    });
  }
  if (selected.some((s) => s.type === "DISABLED")) {
    throw new AllocationError("SEAT_UNAVAILABLE", "صندلی غیرفعال قابل انتخاب نیست");
  }
  const pink = selected.filter(isPink).length;
  if (pink > 0 && women === 0) {
    throw new AllocationError("ANCHOR_NOT_ALLOWED", "صندلی‌های صورتی ویژه خانم‌هاست و آقایان نمی‌توانند آن‌ها را انتخاب کنند");
  }
  if (pink > women) {
    throw new AllocationError("PINK_LIMIT", "تعداد صندلی‌های صورتی نمی‌تواند از تعداد خانم‌ها بیشتر باشد", {
      pink,
      women,
    });
  }
}

export function allocateGroup(
  seats: AllocSeat[],
  anchorSeatId: number,
  women: number,
  men: number,
  strategy: FillStrategy = "anchor_distance",
): AllocationResult {
  validateCounts(women, men);
  const n = women + men;

  const anchor = seats.find((s) => s.id === anchorSeatId);
  if (!anchor || !anchor.isActive || anchor.type === "DISABLED" || !anchor.free) {
    throw new AllocationError("SEAT_UNAVAILABLE", "صندلی انتخاب‌شده در دسترس نیست", { seatId: anchorSeatId });
  }
  if (isPink(anchor) && women === 0) {
    throw new AllocationError("ANCHOR_NOT_ALLOWED", "این صندلی ویژه خانم‌هاست");
  }

  const free = seats.filter(isUsable);
  const freePink = free.filter(isPink).length;
  const freeNormal = free.length - freePink;
  const capacity = freeNormal + Math.min(freePink, women);
  if (capacity < n) {
    throw new AllocationError("CAPACITY_INSUFFICIENT", "ظرفیت کافی برای این تعداد بلیت در این سانس وجود ندارد", {
      capacity,
      requested: n,
    });
  }

  let pinkQuota = Math.min(women, freePink);
  const rowSet = Array.from(new Set(free.map((s) => s.rowIndex))).sort((a, b) => a - b);
  const rows = [anchor.rowIndex, ...rowSet.filter((r) => r !== anchor.rowIndex)];

  const selected: AllocSeat[] = [];
  for (const row of rows) {
    const cands = free.filter((s) => s.rowIndex === row);
    if (strategy === "column_asc") {
      cands.sort((a, b) => a.colIndex - b.colIndex || a.seatNumber - b.seatNumber);
    } else {
      cands.sort(
        (a, b) =>
          Math.abs(a.colIndex - anchor.colIndex) - Math.abs(b.colIndex - anchor.colIndex) ||
          a.colIndex - b.colIndex ||
          a.seatNumber - b.seatNumber,
      );
    }
    for (const s of cands) {
      if (selected.length === n) break;
      if (isPink(s)) {
        if (pinkQuota === 0) continue;
        pinkQuota--;
      }
      selected.push(s);
    }
    if (selected.length === n) break;
  }

  if (selected.length !== n) {
    // طبق اثبات بند ۵.۳ نباید رخ دهد؛ برای ایمنی خطا برمی‌گردانیم و هیچ انتخاب جزئی نمی‌دهیم
    throw new AllocationError("CAPACITY_INSUFFICIENT", "ظرفیت کافی برای این تعداد بلیت وجود ندارد");
  }

  const genders = assignGenders(selected, women);
  const rowCounts = new Map<number, number>();
  for (const s of selected) rowCounts.set(s.rowIndex, (rowCounts.get(s.rowIndex) ?? 0) + 1);
  const rowSummary = Array.from(rowCounts, ([rowIndex, count]) => ({ rowIndex, count })).sort(
    (a, b) => a.rowIndex - b.rowIndex,
  );

  const warnings: string[] = [];
  if (rowSummary.length > 1) warnings.push("ظرفیت ردیف انتخابی کافی نبود؛ گروه در چند ردیف تقسیم شد.");
  if (selected.some(isPink)) warnings.push("بخشی از صندلی‌ها در ردیف‌های ویژه خانم‌هاست.");

  return {
    seats: selected.map((s) => ({ seatId: s.id, gender: genders.get(s.id) as Gender })),
    women,
    men,
    rowSummary,
    warnings,
  };
}
