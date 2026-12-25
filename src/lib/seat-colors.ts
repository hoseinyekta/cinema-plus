import type { SeatDTO } from "@/lib/types";

export const SEAT_COLORS = {
  free: "#3b82f6",
  pink: "#ec4899",
  vip: "#a855f7",
  booked: "#52525b",
  held: "#f59e0b",
  selected: "#22c55e",
  disabled: "#7f1d1d",
} as const;

export function seatColor(seat: SeatDTO, selected: boolean): string {
  if (selected) return SEAT_COLORS.selected;
  if (seat.status === "DISABLED") return SEAT_COLORS.disabled;
  if (seat.status === "BOOKED") return SEAT_COLORS.booked;
  if (seat.status === "HELD") return SEAT_COLORS.held;
  if (seat.type === "WOMEN") return SEAT_COLORS.pink;
  if (seat.type === "VIP") return SEAT_COLORS.vip;
  return SEAT_COLORS.free;
}

export const SEAT_TYPE_FA: Record<string, string> = {
  NORMAL: "عادی",
  WOMEN: "ویژه خانم‌ها",
  VIP: "VIP",
  DISABLED: "غیرفعال",
};

export const SEAT_STATUS_FA: Record<string, string> = {
  FREE: "آزاد",
  HELD: "در حال رزرو توسط دیگری",
  BOOKED: "رزروشده",
  DISABLED: "غیرفعال",
  MINE: "نگهداری‌شده برای شما",
};
