import { describe, expect, it } from "vitest";
import {
  AllocationError,
  allocateGroup,
  assignGenders,
  validateManualSelection,
  type AllocSeat,
} from "@/lib/allocation";

function hall(rows = 14, cols = 20, pinkRows = 4, blocked: (r: number, c: number) => boolean = () => false): AllocSeat[] {
  const out: AllocSeat[] = [];
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      out.push({
        id: (r - 1) * cols + c,
        rowIndex: r,
        colIndex: c,
        seatNumber: c,
        type: r > rows - pinkRows ? "WOMEN" : "NORMAL",
        isActive: true,
        free: !blocked(r, c),
      });
    }
  }
  return out;
}
const idOf = (r: number, c: number, cols = 20) => (r - 1) * cols + c;
const byId = (seats: AllocSeat[]) => new Map(seats.map((s) => [s.id, s]));

function expectError(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AllocationError);
    expect((e as AllocationError).code).toBe(code);
    return;
  }
  throw new Error(`expected error ${code}`);
}

describe("allocateGroup", () => {
  it("همه صندلی‌ها در ردیف لنگر کافی است", () => {
    const seats = hall();
    const r = allocateGroup(seats, idOf(5, 10), 2, 3);
    const m = byId(seats);
    expect(r.seats).toHaveLength(5);
    expect(r.seats.every((s) => m.get(s.seatId)!.rowIndex === 5)).toBe(true);
    expect(r.seats.map((s) => m.get(s.seatId)!.colIndex).sort((a, b) => a - b)).toEqual([8, 9, 10, 11, 12]);
    expect(r.warnings).toHaveLength(0);
  });

  it("ردیف لنگر کم‌ظرفیت: باقی از ردیف‌های نزدیک پرده پر می‌شود", () => {
    const seats = hall(14, 20, 4, (r, c) => r === 3 && ![9, 10, 11].includes(c));
    const r = allocateGroup(seats, idOf(3, 10), 0, 5);
    expect(r.rowSummary).toEqual([
      { rowIndex: 1, count: 2 },
      { rowIndex: 3, count: 3 },
    ]);
    expect(r.warnings.length).toBeGreaterThan(0);
    const m = byId(seats);
    const row1 = r.seats.filter((s) => m.get(s.seatId)!.rowIndex === 1).map((s) => m.get(s.seatId)!.colIndex);
    expect(row1.sort((a, b) => a - b)).toEqual([9, 10]); // نزدیک‌ترین به ستون لنگر، قطعی
  });

  it("ردیف لنگر صورتی با خانم‌ها", () => {
    const seats = hall();
    const r = allocateGroup(seats, idOf(12, 10), 3, 0);
    const m = byId(seats);
    expect(r.seats.every((s) => m.get(s.seatId)!.rowIndex === 12 && s.gender === "WOMAN")).toBe(true);
  });

  it("لنگر صورتی با آقایان: خطا", () => {
    expectError(() => allocateGroup(hall(), idOf(12, 10), 0, 3), "ANCHOR_NOT_ALLOWED");
    expectError(() => allocateGroup(hall(), idOf(14, 1), 0, 1), "ANCHOR_NOT_ALLOWED");
  });

  it("خانم‌ها کمتر از صندلی صورتی لازم: صورتی فقط تا سقف خانم‌ها", () => {
    const seats = hall();
    const r = allocateGroup(seats, idOf(12, 10), 2, 3);
    const m = byId(seats);
    const pink = r.seats.filter((s) => m.get(s.seatId)!.type === "WOMEN");
    expect(pink).toHaveLength(2);
    expect(r.seats).toHaveLength(5);
    expect(r.seats.filter((s) => s.gender === "WOMAN")).toHaveLength(2);
    expect(r.seats.filter((s) => s.gender === "MAN")).toHaveLength(3);
  });

  it("ظرفیت کل کافی نیست: خطا و بدون انتخاب جزئی", () => {
    expectError(() => allocateGroup(hall(2, 3, 0), 1, 3, 4), "CAPACITY_INSUFFICIENT");
    // ظرفیت = ۳ عادی + min(۳ صورتی, ۱ خانم) = ۴ < ۵
    expectError(() => allocateGroup(hall(2, 3, 1), 1, 1, 4), "CAPACITY_INSUFFICIENT");
  });

  it("ظرفیت دقیقاً کافی (Exact Fit)", () => {
    const seats = hall(2, 3, 1);
    const r = allocateGroup(seats, 1, 2, 3);
    expect(r.seats).toHaveLength(5);
    const m = byId(seats);
    expect(r.seats.filter((s) => m.get(s.seatId)!.type === "WOMEN")).toHaveLength(2);
  });

  it("حالت مرزی N=1 و N=50", () => {
    const one = allocateGroup(hall(), idOf(4, 7), 0, 1);
    expect(one.seats).toEqual([{ seatId: idOf(4, 7), gender: "MAN" }]);
    const fifty = allocateGroup(hall(), idOf(4, 7), 20, 30);
    expect(fifty.seats).toHaveLength(50);
    expect(new Set(fifty.seats.map((s) => s.seatId)).size).toBe(50);
  });

  it("اعتبارسنجی تعداد", () => {
    const s = hall();
    expectError(() => allocateGroup(s, 1, 0, 0), "VALIDATION");
    expectError(() => allocateGroup(s, 1, 26, 25), "VALIDATION");
    expectError(() => allocateGroup(s, 1, -1, 3), "VALIDATION");
    expectError(() => allocateGroup(s, 1, 1.5, 3), "VALIDATION");
  });

  it("فقط آقا و فقط خانم", () => {
    const seats = hall();
    const m = byId(seats);
    const men = allocateGroup(seats, idOf(2, 1), 0, 50);
    expect(men.seats.every((s) => m.get(s.seatId)!.type !== "WOMEN" && s.gender === "MAN")).toBe(true);
    const women = allocateGroup(seats, idOf(2, 1), 10, 0);
    expect(women.seats.every((s) => s.gender === "WOMAN")).toBe(true);
  });

  it("صندلی غیرفعال یا رزروشده انتخاب نمی‌شود", () => {
    const seats = hall(14, 20, 4, (r, c) => r === 5 && c >= 8 && c <= 12 && c !== 10);
    seats.find((s) => s.id === idOf(5, 11))!.isActive = false;
    const r = allocateGroup(seats, idOf(5, 10), 0, 6);
    const chosen = r.seats.map((s) => s.seatId);
    for (const c of [8, 9, 11, 12]) expect(chosen).not.toContain(idOf(5, c));
    expect(chosen).toContain(idOf(5, 10));
    expectError(() => allocateGroup(seats, idOf(5, 9), 0, 1), "SEAT_UNAVAILABLE");
    expectError(() => allocateGroup(seats, idOf(5, 11), 0, 1), "SEAT_UNAVAILABLE");
  });

  it("تعیین قطعی: دو اجرای یکسان خروجی یکسان", () => {
    const seats = hall(14, 20, 4, (r, c) => (r * 7 + c * 3) % 5 === 0);
    const a = allocateGroup(seats, idOf(6, 9), 3, 4);
    const b = allocateGroup(seats, idOf(6, 9), 3, 4);
    expect(a).toEqual(b);
  });

  it("تعداد صورتی هرگز بیشتر از خانم‌ها نیست و تعداد WOMAN دقیقاً برابر خانم‌هاست", () => {
    const seats = hall();
    const m = byId(seats);
    for (const anchorRow of [1, 8, 10, 11, 14]) {
      for (let women = 0; women <= 8; women++) {
        for (const men of [0, 1, 5, 12]) {
          if (women + men < 1) continue;
          const anchor = idOf(anchorRow, 10);
          if (anchorRow > 10 && women === 0) continue;
          const r = allocateGroup(seats, anchor, women, men);
          const pink = r.seats.filter((s) => m.get(s.seatId)!.type === "WOMEN").length;
          expect(pink).toBeLessThanOrEqual(women);
          expect(r.seats.filter((s) => s.gender === "WOMAN")).toHaveLength(women);
          expect(r.seats).toHaveLength(women + men);
        }
      }
    }
  });

  it("استراتژی column_asc", () => {
    const seats = hall();
    const r = allocateGroup(seats, idOf(5, 10), 0, 3, "column_asc");
    const m = byId(seats);
    expect(r.seats.map((s) => m.get(s.seatId)!.colIndex)).toEqual([1, 2, 3]);
  });
});

describe("assignGenders / validateManualSelection", () => {
  it("ابتدا صورتی‌ها، سپس عادی‌ها به‌ترتیب", () => {
    const g = assignGenders(
      [
        { id: 1, type: "NORMAL" },
        { id: 2, type: "WOMEN" },
        { id: 3, type: "NORMAL" },
        { id: 4, type: "NORMAL" },
      ],
      2,
    );
    expect(g.get(2)).toBe("WOMAN");
    expect(g.get(1)).toBe("WOMAN");
    expect(g.get(3)).toBe("MAN");
    expect(g.get(4)).toBe("MAN");
  });

  it("جنسیت مستقل از ترتیب ورودی است (پیشنهاد = رزرو نهایی)", () => {
    const a = [
      { id: 5, type: "NORMAL" as const, rowIndex: 3, colIndex: 10 },
      { id: 3, type: "NORMAL" as const, rowIndex: 3, colIndex: 8 },
      { id: 4, type: "NORMAL" as const, rowIndex: 3, colIndex: 9 },
    ];
    const g1 = assignGenders(a, 1);
    const g2 = assignGenders([...a].reverse(), 1);
    expect([...g1.entries()].sort()).toEqual([...g2.entries()].sort());
    expect(g1.get(3)).toBe("WOMAN");
  });

  it("آقایان نمی‌توانند صورتی انتخاب کنند؛ سقف صورتی؛ تعداد دقیق", () => {
    expectError(() => validateManualSelection([{ id: 1, type: "WOMEN" }], 0, 1), "ANCHOR_NOT_ALLOWED");
    expectError(
      () =>
        validateManualSelection(
          [
            { id: 1, type: "WOMEN" },
            { id: 2, type: "WOMEN" },
          ],
          1,
          1,
        ),
      "PINK_LIMIT",
    );
    expectError(() => validateManualSelection([{ id: 1, type: "NORMAL" }], 1, 1), "SELECTION_COUNT");
    expect(() =>
      validateManualSelection(
        [
          { id: 1, type: "WOMEN" },
          { id: 2, type: "NORMAL" },
        ],
        1,
        1,
      ),
    ).not.toThrow();
  });
});
