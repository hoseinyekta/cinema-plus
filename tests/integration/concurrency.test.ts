import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db, pool } from "@/db";
import { bookings, cinemas, movies, payments, seats, showtimeSeats, showtimes, tickets, users } from "@/db/schema";
import { ApiError } from "@/lib/errors";
import { createBooking } from "@/lib/services/bookings";
import { createHold, expireHolds, releaseHolds } from "@/lib/services/holds";
import { confirmPayment, startPayment } from "@/lib/services/payments";
import { createHall } from "@/lib/services/halls";

const tag = `t${Date.now()}`;
let cinemaId = 0;
let hallId = 0;
let movieId = 0;
let showtimeId = 0;
let userIds: number[] = [];
let seatIds: number[] = []; // row-major؛ ۳ ردیف × ۴ ستون، ردیف ۳ صورتی

beforeAll(async () => {
  const [c] = await db.insert(cinemas).values({ name: `T-${tag}`, city: "تهران" }).returning();
  cinemaId = c.id;
  const hall = await db.transaction((tx) =>
    createHall(tx, {
      cinemaId, name: `H-${tag}`, rows: 3, cols: 4, aisles: [], womenRowsCount: 1,
      screenWidth: 8, screenHeight: 4, screenBottomY: 1, screenZ: 0, seatWidth: 0.55, seatPitchX: 0.6,
      rowPitchZ: 1.1, firstRowZ: 5, floorSlope: 0.03,
    }),
  );
  hallId = hall.id;
  const [m] = await db.insert(movies).values({ title: `M-${tag}`, durationMin: 90 }).returning();
  movieId = m.id;
  const [st] = await db
    .insert(showtimes)
    .values({ movieId, hallId, startsAt: new Date(Date.now() + 86_400_000), endsAt: new Date(Date.now() + 86_400_000 + 5_400_000) })
    .returning();
  showtimeId = st.id;
  const hs = await db.select().from(seats).where(eq(seats.hallId, hallId)).orderBy(seats.rowIndex, seats.seatNumber);
  seatIds = hs.map((s) => s.id);
  await db.insert(showtimeSeats).values(seatIds.map((id) => ({ showtimeId, seatId: id })));
  const us = await db
    .insert(users)
    .values(Array.from({ length: 22 }, (_, i) => ({ name: `U${i}`, phone: `08${tag.slice(-6)}${String(i).padStart(3, "0")}`.slice(0, 20), passwordHash: "x" })))
    .returning();
  userIds = us.map((u) => u.id);
});

afterAll(async () => {
  await db.delete(bookings).where(eq(bookings.showtimeId, showtimeId));
  await db.delete(showtimes).where(eq(showtimes.id, showtimeId));
  await db.delete(cinemas).where(eq(cinemas.id, cinemaId));
  await db.delete(movies).where(eq(movies.id, movieId));
  await db.delete(users).where(inArray(users.id, userIds));
  await pool.end();
});

describe("Hold هم‌زمان", () => {
  it("۲۰ درخواست موازی روی یک صندلی: دقیقاً یک موفقیت و ۱۹ خطای ۴۰۹", async () => {
    const target = seatIds[0];
    const results = await Promise.allSettled(userIds.slice(0, 20).map((u) => createHold(u, showtimeId, [target], 0, 1)));
    const ok = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(rejected).toHaveLength(19);
    for (const r of rejected) {
      expect(r.reason).toBeInstanceOf(ApiError);
      expect((r.reason as ApiError).status).toBe(409);
      expect((r.reason as ApiError).code).toBe("SEAT_CONFLICT");
    }
    await db.update(showtimeSeats).set({ status: "FREE", holdUserId: null, holdExpiresAt: null }).where(eq(showtimeSeats.showtimeId, showtimeId));
  });

  it("Hold گروهی All-or-Nothing: در تعارض هیچ صندلی‌ای قفل نمی‌شود", async () => {
    const [s1, s2, s3] = seatIds;
    await createHold(userIds[0], showtimeId, [s3], 0, 1);
    await expect(createHold(userIds[1], showtimeId, [s1, s2, s3], 0, 3)).rejects.toMatchObject({ status: 409, code: "SEAT_CONFLICT" });
    const rows = await db.select().from(showtimeSeats).where(and(eq(showtimeSeats.showtimeId, showtimeId), inArray(showtimeSeats.seatId, [s1, s2])));
    expect(rows.every((r) => r.status === "FREE" && r.holdUserId === null)).toBe(true);
    await releaseHolds(userIds[0], showtimeId);
  });

  it("قوانین صورتی: آقا نمی‌تواند صندلی صورتی را Hold کند", async () => {
    const pink = seatIds[8];
    await expect(createHold(userIds[2], showtimeId, [pink], 0, 1)).rejects.toMatchObject({ code: "ANCHOR_NOT_ALLOWED" });
    await expect(createHold(userIds[2], showtimeId, [pink, seatIds[9]], 1, 1)).rejects.toMatchObject({ code: "PINK_LIMIT" });
    await expect(createHold(userIds[2], showtimeId, [pink], 1, 0)).resolves.toBeTruthy();
    await releaseHolds(userIds[2], showtimeId);
  });

  it("انقضای Hold و آزادسازی خودکار", async () => {
    const s = seatIds[4];
    await createHold(userIds[3], showtimeId, [s], 0, 1);
    await db.update(showtimeSeats).set({ holdExpiresAt: new Date(Date.now() - 1000) }).where(and(eq(showtimeSeats.showtimeId, showtimeId), eq(showtimeSeats.seatId, s)));
    // Hold منقضی در کوئری‌ها آزاد حساب می‌شود
    await expect(createHold(userIds[4], showtimeId, [s], 0, 1)).resolves.toBeTruthy();
    await releaseHolds(userIds[4], showtimeId);
    await createHold(userIds[3], showtimeId, [s], 0, 1);
    await db.update(showtimeSeats).set({ holdExpiresAt: new Date(Date.now() - 1000) }).where(and(eq(showtimeSeats.showtimeId, showtimeId), eq(showtimeSeats.seatId, s)));
    const r = await expireHolds();
    expect(r.seats).toBeGreaterThanOrEqual(1);
    const [row] = await db.select().from(showtimeSeats).where(and(eq(showtimeSeats.showtimeId, showtimeId), eq(showtimeSeats.seatId, s)));
    expect(row.status).toBe("FREE");
  });
});

describe("پرداخت Idempotent", () => {
  it("Callback تکراری و هم‌زمان: یک پرداخت موفق و یک بلیت", async () => {
    const u = userIds[5];
    await createHold(u, showtimeId, [seatIds[5], seatIds[6]], 1, 1);
    const b = await createBooking(u, showtimeId, { name: "تست", phone: "09120000000" });
    const pay = await startPayment(u, b.id, "http://localhost");
    // پرداخت در درگاه Mock انجام شد
    await db.update(payments).set({ rawPayload: { mockPaid: true } }).where(eq(payments.authority, pay.authority));
    const results = await Promise.all([
      confirmPayment(pay.authority, "OK"),
      confirmPayment(pay.authority, "OK"),
      confirmPayment(pay.authority, "OK"),
    ]);
    expect(results.every((r) => r.ok && r.trackingCode === b.trackingCode)).toBe(true);
    const t = await db.select().from(tickets).where(eq(tickets.bookingId, b.id));
    expect(t).toHaveLength(1);
    const p = await db.select().from(payments).where(eq(payments.bookingId, b.id));
    expect(p).toHaveLength(1);
    expect(p[0].status).toBe("SUCCESS");
    const booked = await db.select().from(showtimeSeats).where(and(eq(showtimeSeats.showtimeId, showtimeId), eq(showtimeSeats.bookingId, b.id)));
    expect(booked).toHaveLength(2);
    expect(booked.every((r) => r.status === "BOOKED")).toBe(true);
    // صندلی رزروشده دیگر قابل Hold نیست
    await expect(createHold(userIds[6], showtimeId, [seatIds[5]], 0, 1)).rejects.toMatchObject({ status: 409 });
  });

  it("پرداخت ناموفق: Hold آزاد و رزرو لغو می‌شود", async () => {
    const u = userIds[7];
    await createHold(u, showtimeId, [seatIds[2]], 0, 1);
    const b = await createBooking(u, showtimeId, { name: "تست", phone: "09120000000" });
    const pay = await startPayment(u, b.id, "http://localhost");
    const r = await confirmPayment(pay.authority, "NOK");
    expect(r.ok).toBe(false);
    const [row] = await db.select().from(showtimeSeats).where(and(eq(showtimeSeats.showtimeId, showtimeId), eq(showtimeSeats.seatId, seatIds[2])));
    expect(row.status).toBe("FREE");
  });
});
