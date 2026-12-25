import { and, eq, inArray, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, seats, showtimeSeats, showtimes } from "@/db/schema";
import type { Tx } from "@/db/types";
import { assignGenders, validateManualSelection } from "@/lib/allocation";
import { ApiError } from "@/lib/errors";

export function holdTtlMs(): number {
  const m = Number(process.env.HOLD_TTL_MINUTES ?? 10);
  return (Number.isFinite(m) && m > 0 ? m : 10) * 60_000;
}

const FREE_PATCH = {
  status: "FREE" as const,
  holdUserId: null,
  holdExpiresAt: null,
  holdWomen: null,
  holdMen: null,
  bookingId: null,
};

/**
 * ثبت Hold به‌صورت All-or-Nothing.
 * همه ردیف‌های مرتبط (درخواستی + Hold های فعلی کاربر) با یک SELECT ... FOR UPDATE مرتب‌شده قفل می‌شوند
 * تا هم‌زمانی امن باشد و Deadlock رخ ندهد.
 */
export async function createHold(userId: number, showtimeId: number, seatIds: number[], women: number, men: number) {
  const ids = Array.from(new Set(seatIds));
  if (ids.length !== seatIds.length) throw new ApiError(422, "VALIDATION", "صندلی تکراری ارسال شده است");

  return db.transaction(async (tx) => {
    const [st] = await tx.select().from(showtimes).where(eq(showtimes.id, showtimeId));
    if (!st || st.status !== "SCHEDULED") throw new ApiError(404, "NOT_FOUND", "سانس یافت نشد");
    if (st.startsAt <= new Date()) throw new ApiError(409, "SHOWTIME_STARTED", "زمان این سانس گذشته است");

    const rows = await tx
      .select({ ss: showtimeSeats, seat: seats })
      .from(showtimeSeats)
      .innerJoin(seats, eq(showtimeSeats.seatId, seats.id))
      .where(
        and(
          eq(showtimeSeats.showtimeId, showtimeId),
          or(
            inArray(showtimeSeats.seatId, ids),
            and(eq(showtimeSeats.holdUserId, userId), eq(showtimeSeats.status, "HELD")),
          ),
        ),
      )
      .orderBy(showtimeSeats.id)
      .for("update", { of: showtimeSeats });

    const requested = rows.filter((r) => ids.includes(r.seat.id));
    if (requested.length !== ids.length) throw new ApiError(404, "SEAT_NOT_FOUND", "صندلی انتخاب‌شده در این سانس وجود ندارد");

    const now = new Date();
    const conflicts = requested.filter(({ ss, seat }) => {
      if (ss.status === "BOOKED" || ss.status === "DISABLED") return true;
      if (!seat.isActive || seat.type === "DISABLED") return true;
      return ss.status === "HELD" && ss.holdUserId !== userId && !!ss.holdExpiresAt && ss.holdExpiresAt > now;
    });
    if (conflicts.length) {
      throw new ApiError(409, "SEAT_CONFLICT", "برخی از صندلی‌های انتخابی دیگر در دسترس نیستند", {
        seatIds: conflicts.map((c) => c.seat.id),
        labels: conflicts.map((c) => `${c.seat.rowLabel}${c.seat.seatNumber}`),
      });
    }

    validateManualSelection(
      requested.map((r) => ({ id: r.seat.id, type: r.seat.type })),
      women,
      men,
    );

    // آزادسازی Hold های قبلی کاربر که در انتخاب جدید نیستند + لغو رزروهای PENDING قبلی
    const mineOld = rows.filter((r) => r.ss.holdUserId === userId && r.ss.status === "HELD");
    const oldBookingIds = Array.from(new Set(mineOld.map((r) => r.ss.bookingId).filter((v): v is number => v != null)));
    if (oldBookingIds.length) {
      await tx
        .update(bookings)
        .set({ status: "CANCELLED", cancelReason: "جایگزین‌شدن انتخاب صندلی" })
        .where(and(inArray(bookings.id, oldBookingIds), eq(bookings.status, "PENDING")));
    }
    const toRelease = mineOld.filter((r) => !ids.includes(r.seat.id)).map((r) => r.ss.id);
    if (toRelease.length) {
      await tx
        .update(showtimeSeats)
        .set({ ...FREE_PATCH, version: sql`${showtimeSeats.version} + 1` })
        .where(inArray(showtimeSeats.id, toRelease));
    }

    const expiresAt = new Date(now.getTime() + holdTtlMs());
    await tx
      .update(showtimeSeats)
      .set({
        status: "HELD",
        holdUserId: userId,
        holdExpiresAt: expiresAt,
        holdWomen: women,
        holdMen: men,
        bookingId: null,
        version: sql`${showtimeSeats.version} + 1`,
      })
      .where(inArray(showtimeSeats.id, requested.map((r) => r.ss.id)));

    const genders = assignGenders(
      requested.map((r) => ({ id: r.seat.id, type: r.seat.type, rowIndex: r.seat.rowIndex, colIndex: r.seat.colIndex })),
      women,
    );
    return {
      seatIds: ids,
      expiresAt: expiresAt.toISOString(),
      women,
      men,
      assignments: ids.map((id) => ({ seatId: id, gender: genders.get(id) })),
    };
  });
}

export async function releaseSeatsOfBooking(tx: Tx, bookingId: number) {
  await tx
    .update(showtimeSeats)
    .set({ ...FREE_PATCH, version: sql`${showtimeSeats.version} + 1` })
    .where(and(eq(showtimeSeats.bookingId, bookingId), inArray(showtimeSeats.status, ["HELD", "BOOKED"])));
}

export async function releaseHolds(userId: number, showtimeId: number): Promise<number> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(showtimeSeats)
      .where(
        and(
          eq(showtimeSeats.showtimeId, showtimeId),
          eq(showtimeSeats.holdUserId, userId),
          eq(showtimeSeats.status, "HELD"),
        ),
      )
      .orderBy(showtimeSeats.id)
      .for("update");
    if (!rows.length) return 0;
    const bookingIds = Array.from(new Set(rows.map((r) => r.bookingId).filter((v): v is number => v != null)));
    if (bookingIds.length) {
      await tx
        .update(bookings)
        .set({ status: "CANCELLED", cancelReason: "لغو توسط کاربر" })
        .where(and(inArray(bookings.id, bookingIds), eq(bookings.status, "PENDING")));
    }
    await tx
      .update(showtimeSeats)
      .set({ ...FREE_PATCH, version: sql`${showtimeSeats.version} + 1` })
      .where(inArray(showtimeSeats.id, rows.map((r) => r.id)));
    return rows.length;
  });
}

/** Job دوره‌ای: آزادسازی Hold های منقضی و منقضی‌کردن رزروهای PENDING */
export async function expireHolds(): Promise<{ seats: number; bookings: number }> {
  const now = new Date();
  return db.transaction(async (tx) => {
    const expiredBookings = await tx
      .update(bookings)
      .set({ status: "EXPIRED" })
      .where(and(eq(bookings.status, "PENDING"), lt(bookings.expiresAt, now)))
      .returning({ id: bookings.id });
    const freed = await tx
      .update(showtimeSeats)
      .set({ ...FREE_PATCH, version: sql`${showtimeSeats.version} + 1` })
      .where(and(eq(showtimeSeats.status, "HELD"), lt(showtimeSeats.holdExpiresAt, now)))
      .returning({ id: showtimeSeats.id });
    return { seats: freed.length, bookings: expiredBookings.length };
  });
}
