import { tehranNowParts } from "@/lib/time";
import type { SeatClass } from "@/lib/allocation";

export interface PriceRule {
  id: number;
  hallId: number;
  seatType: SeatClass;
  rowFrom: number | null;
  rowTo: number | null;
  timeRule: "ANY" | "WEEKEND" | "PEAK";
  amountToman: number;
  priority: number;
}

export function matchesTimeRule(rule: PriceRule["timeRule"], startsAt: Date): boolean {
  if (rule === "ANY") return true;
  const p = tehranNowParts(startsAt);
  if (rule === "WEEKEND") return p.dow === 4 || p.dow === 5; // پنجشنبه و جمعه
  return p.hh >= 18; // PEAK
}

function rowMatches(r: PriceRule, row: number) {
  return (r.rowFrom == null || row >= r.rowFrom) && (r.rowTo == null || row <= r.rowTo);
}

function rowSpan(r: PriceRule) {
  return (r.rowTo ?? 999) - (r.rowFrom ?? 0);
}

/** قانون خاص‌تر در اولویت است: priority، سپس قانون زمانی، سپس بازه ردیف باریک‌تر */
export function resolvePrice(
  rules: PriceRule[],
  seat: { type: SeatClass; rowIndex: number },
  startsAt: Date,
): number {
  const pick = (type: SeatClass) =>
    rules
      .filter((r) => r.seatType === type && rowMatches(r, seat.rowIndex) && matchesTimeRule(r.timeRule, startsAt))
      .sort(
        (a, b) =>
          b.priority - a.priority ||
          Number(b.timeRule !== "ANY") - Number(a.timeRule !== "ANY") ||
          rowSpan(a) - rowSpan(b) ||
          b.id - a.id,
      )[0];
  const rule = pick(seat.type) ?? (seat.type === "VIP" ? pick("NORMAL") : undefined);
  if (!rule) throw new Error(`قیمتی برای صندلی نوع ${seat.type} ردیف ${seat.rowIndex} تعریف نشده است`);
  return rule.amountToman;
}
