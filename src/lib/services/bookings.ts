import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  bookingItems,
  bookings,
  cinemas,
  halls,
  movies,
  payments,
  prices,
  seats,
  showtimeSeats,
  showtimes,
} from "@/db/schema";
import { assignGenders } from "@/lib/allocation";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { resolvePrice } from "@/lib/pricing";
import { holdTtlMs, releaseSeatsOfBooking } from "@/lib/services/holds";
import { generateTrackingCode } from "@/lib/tickets";
import type { BookingDTO } from "@/lib/types";

export async function createBooking(
  userId: number,
  showtimeId: number,
  customer: { name: string; phone: string; email?: string | null },
) {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({ ss: showtimeSeats, seat: seats })
      .from(showtimeSeats)
      .innerJoin(seats, eq(showtimeSeats.seatId, seats.id))
      .where(
        and(
          eq(showtimeSeats.showtimeId, showtimeId),
          eq(showtimeSeats.holdUserId, userId),
          eq(showtimeSeats.status, "HELD"),
        ),
      )
      .orderBy(showtimeSeats.id)
      .for("update", { of: showtimeSeats });

    const now = new Date();
    const active = rows.filter((r) => r.ss.holdExpiresAt && r.ss.holdExpiresAt > now);
    if (!active.length) {
      throw new ApiError(409, "HOLD_EXPIRED", "زمان نگهداری صندلی‌ها تمام شده است؛ دوباره صندلی انتخاب کنید");
    }
    const women = active[0].ss.holdWomen ?? 0;
    const men = active[0].ss.holdMen ?? 0;
    if (active.length !== women + men) {
      throw new ApiError(409, "HOLD_EXPIRED", "نگهداری صندلی‌ها ناقص است؛ دوباره صندلی انتخاب کنید");
    }

    const oldIds = Array.from(new Set(active.map((r) => r.ss.bookingId).filter((v): v is number => v != null)));
    if (oldIds.length) {
      await tx
        .update(bookings)
        .set({ status: "CANCELLED", cancelReason: "جایگزین‌شدن با رزرو جدید" })
        .where(and(inArray(bookings.id, oldIds), eq(bookings.status, "PENDING")));
    }

    const [st] = await tx.select().from(showtimes).where(eq(showtimes.id, showtimeId));
    if (!st || st.startsAt <= now) throw new ApiError(409, "SHOWTIME_STARTED", "زمان این سانس گذشته است");
    const rules = await tx.select().from(prices).where(eq(prices.hallId, st.hallId));
    const genders = assignGenders(
      active.map((r) => ({ id: r.seat.id, type: r.seat.type, rowIndex: r.seat.rowIndex, colIndex: r.seat.colIndex })),
      women,
    );
    let items: { seatId: number; price: number; gender: "WOMAN" | "MAN" }[];
    try {
      items = active.map((r) => ({
        seatId: r.seat.id,
        price: resolvePrice(rules, r.seat, st.startsAt),
        gender: genders.get(r.seat.id) as "WOMAN" | "MAN",
      }));
    } catch (e) {
      throw new ApiError(500, "PRICE_NOT_FOUND", e instanceof Error ? e.message : "قیمت یافت نشد");
    }
    const total = items.reduce((s, i) => s + i.price, 0);

    let code = generateTrackingCode();
    for (let i = 0; i < 5; i++) {
      const [dup] = await tx.select({ id: bookings.id }).from(bookings).where(eq(bookings.trackingCode, code));
      if (!dup) break;
      code = generateTrackingCode();
    }

    const expiresAt = new Date(now.getTime() + holdTtlMs());
    const [booking] = await tx
      .insert(bookings)
      .values({
        userId,
        showtimeId,
        trackingCode: code,
        womenCount: women,
        menCount: men,
        totalSeats: items.length,
        totalAmountToman: total,
        status: "PENDING",
        customerName: customer.name,
        customerPhone: customer.phone,
        customerEmail: customer.email ?? null,
        expiresAt,
      })
      .returning();
    await tx.insert(bookingItems).values(
      items.map((i) => ({
        bookingId: booking.id,
        seatId: i.seatId,
        priceToman: i.price,
        genderAssigned: i.gender,
      })),
    );
    await tx
      .update(showtimeSeats)
      .set({ bookingId: booking.id, holdExpiresAt: expiresAt, version: sql`${showtimeSeats.version} + 1` })
      .where(inArray(showtimeSeats.id, active.map((r) => r.ss.id)));
    return { id: booking.id, trackingCode: code, totalAmountToman: total, expiresAt: expiresAt.toISOString() };
  });
}

export async function loadBookingDTO(bookingId: number): Promise<BookingDTO | null> {
  const [row] = await db
    .select({ b: bookings, st: showtimes, m: movies, h: halls, c: cinemas })
    .from(bookings)
    .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
    .innerJoin(movies, eq(showtimes.movieId, movies.id))
    .innerJoin(halls, eq(showtimes.hallId, halls.id))
    .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id))
    .where(eq(bookings.id, bookingId));
  if (!row) return null;
  const items = await db
    .select({ i: bookingItems, s: seats })
    .from(bookingItems)
    .innerJoin(seats, eq(bookingItems.seatId, seats.id))
    .where(eq(bookingItems.bookingId, bookingId))
    .orderBy(seats.rowIndex, seats.seatNumber);
  const b = row.b;
  return {
    id: b.id,
    trackingCode: b.trackingCode,
    status: b.status,
    womenCount: b.womenCount,
    menCount: b.menCount,
    totalSeats: b.totalSeats,
    totalAmountToman: b.totalAmountToman,
    cancelReason: b.cancelReason,
    customerName: b.customerName,
    customerPhone: b.customerPhone,
    customerEmail: b.customerEmail,
    expiresAt: b.expiresAt ? b.expiresAt.toISOString() : null,
    createdAt: b.createdAt.toISOString(),
    showtime: {
      id: row.st.id,
      startsAt: row.st.startsAt.toISOString(),
      endsAt: row.st.endsAt.toISOString(),
      movieId: row.m.id,
      movieTitle: row.m.title,
      posterPath: row.m.posterPath,
      hallName: row.h.name,
      cinemaName: row.c.name,
    },
    items: items.map(({ i, s }) => ({
      seatId: s.id,
      label: `${s.rowLabel}${s.seatNumber}`,
      rowLabel: s.rowLabel,
      seatNumber: s.seatNumber,
      type: s.type,
      priceToman: i.priceToman,
      gender: i.genderAssigned,
    })),
  };
}

export async function listUserBookings(userId: number, page: number, size: number) {
  const where = eq(bookings.userId, userId);
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(bookings).where(where);
  const ids = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(where)
    .orderBy(desc(bookings.createdAt))
    .limit(size)
    .offset((page - 1) * size);
  const items = (await Promise.all(ids.map((r) => loadBookingDTO(r.id)))).filter((b): b is BookingDTO => !!b);
  return { items, page, size, total: count };
}

export async function cancelBookingByAdmin(adminId: number, bookingId: number, reason: string) {
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for("update");
    if (!b) throw new ApiError(404, "NOT_FOUND", "رزرو یافت نشد");
    if (b.status === "CANCELLED") throw new ApiError(409, "ALREADY_CANCELLED", "این رزرو قبلاً لغو شده است");
    await releaseSeatsOfBooking(tx, b.id);
    await tx.update(bookings).set({ status: "CANCELLED", cancelReason: reason }).where(eq(bookings.id, b.id));
    let refund: "STUB_REFUND_PENDING" | "NONE" = "NONE";
    if (b.status === "PAID") {
      // Refund Stub: بازپرداخت واقعی در نسخه‌های بعد؛ فعلاً وضعیت پرداخت علامت‌گذاری می‌شود
      await tx
        .update(payments)
        .set({ status: "REFUND_PENDING" })
        .where(and(eq(payments.bookingId, b.id), eq(payments.status, "SUCCESS")));
      refund = "STUB_REFUND_PENDING";
    }
    await audit(tx, {
      actorId: adminId,
      action: "CANCEL",
      entity: "booking",
      entityId: b.id,
      before: { status: b.status },
      after: { status: "CANCELLED", reason, refund },
    });
    return { id: b.id, status: "CANCELLED" as const, refund };
  });
}
