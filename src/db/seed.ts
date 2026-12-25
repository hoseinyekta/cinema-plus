import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  bookingItems,
  bookings,
  cinemas,
  movies,
  payments,
  prices,
  seats,
  showtimeSeats,
  showtimes,
  tickets,
  users,
} from "@/db/schema";
import { assignGenders } from "@/lib/allocation";
import { hashPassword } from "@/lib/auth";
import { resolvePrice } from "@/lib/pricing";
import { createHall } from "@/lib/services/halls";
import { generateTrackingCode, signQr } from "@/lib/tickets";
import { tehranNowParts, tehranToUtc } from "@/lib/time";

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MOVIES = [
  { title: "شب‌های روشن", durationMin: 112, genres: ["درام", "عاشقانه"], ageRating: "+۱۲", status: "now" as const, synopsis: "داستان دو غریبه که در یک شب بارانی در تهران مسیرشان به هم گره می‌خورد و تا سپیده‌دم زندگی‌شان را دوباره می‌سازند.", cast: ["نگار رحیمی", "سامان کیانی"] },
  { title: "پرواز به سوی افق", durationMin: 138, genres: ["ماجراجویی", "علمی‌تخیلی"], ageRating: "+۱۲", status: "now" as const, synopsis: "خدمه یک ایستگاه فضایی برای نجات زمین باید از میان میدان سیارک‌ها عبور کنند؛ سفری که مرز شجاعت و وفاداری را آزمون می‌کند.", cast: ["آرمان صدری", "لیلا فرهمند"] },
  { title: "کافه‌ی آخر خط", durationMin: 98, genres: ["کمدی"], ageRating: "همه سنین", status: "now" as const, synopsis: "صاحب یک کافه قدیمی برای نجات مغازه‌اش دست به کارهایی می‌زند که هر روز او را به ماجرای خنده‌دارتری می‌کشاند.", cast: ["پویا مهرابی", "ساره نیک‌پور"] },
  { title: "سایه‌ی کوه", durationMin: 125, genres: ["هیجان‌انگیز", "جنایی"], ageRating: "+۱۶", status: "now" as const, synopsis: "کارآگاهی جوان در دهکده‌ای کوهستانی پرونده‌ای را باز می‌کند که ریشه‌اش به رازهای سی سال پیش می‌رسد.", cast: ["کامران بهادری", "مینا زارعی"] },
  { title: "رؤیای دریا", durationMin: 90, genres: ["انیمیشن", "خانوادگی"], ageRating: "همه سنین", status: "now" as const, synopsis: "ماهی کوچکی به نام نیلو برای یافتن مروارید گمشده‌ی اقیانوس به سفری شگفت‌انگیز می‌رود.", cast: ["صدای: هستی کرمی", "صدای: بهزاد امینی"] },
  { title: "قلعه‌ی فراموش‌شده", durationMin: 147, genres: ["تاریخی", "حماسی"], ageRating: "+۱۶", status: "now" as const, synopsis: "نبرد پایان‌ناپذیر مدافعان یک قلعه‌ی باستانی در برابر لشکری بی‌شمار؛ حماسه‌ای درباره‌ی ایستادگی.", cast: ["رضا اسدی", "آیدا شفیعی"] },
  { title: "خانه‌ی شماره ۱۳", durationMin: 104, genres: ["وحشت", "هیجان‌انگیز"], ageRating: "+۱۸", status: "now" as const, synopsis: "خانواده‌ای به خانه‌ای قدیمی نقل مکان می‌کنند و کم‌کم می‌فهمند تنها ساکنان آن نیستند.", cast: ["نیلوفر پارسا", "حمید رادمنش"] },
  { title: "ستاره‌ی صبح", durationMin: 118, genres: ["درام", "خانوادگی"], ageRating: "+۱۲", status: "upcoming" as const, synopsis: "دختر نوجوانی که رویای خوانندگی دارد، با حمایت پدربزرگش در برابر همه‌ی موانع می‌ایستد.", cast: ["ترانه علیپور", "فرهاد مجد"] },
  { title: "مأموریت غیرممکن‌تر", durationMin: 132, genres: ["اکشن", "ماجراجویی"], ageRating: "+۱۶", status: "upcoming" as const, synopsis: "تیمی از بهترین عوامل امنیتی باید در ۴۸ ساعت مانع از یک حمله‌ی سایبری جهانی شوند.", cast: ["مهدی کاوه", "الناز شاکردوست"] },
];

export async function seedIfEmpty(): Promise<boolean> {
  const [{ n }] = await db.select({ n: count() }).from(users);
  if (n > 0) return false;
  await seed();
  return true;
}

export async function seed() {
  const pw = {
    admin: process.env.SEED_ADMIN_PASSWORD,
    user: process.env.SEED_USER_PASSWORD,
    staff: process.env.SEED_STAFF_PASSWORD,
  };
  if (!pw.admin || !pw.user || !pw.staff) {
    throw new Error("متغیرهای SEED_ADMIN_PASSWORD / SEED_USER_PASSWORD / SEED_STAFF_PASSWORD تنظیم نشده‌اند");
  }
  const [admin, staff, user, guest] = await db
    .insert(users)
    .values([
      { name: "مدیر سیستم", phone: "09120000000", email: "admin@cinemaplus.local", passwordHash: await hashPassword(pw.admin), role: "admin" },
      { name: "مسئول ورودی", phone: "09120000002", email: "staff@cinemaplus.local", passwordHash: await hashPassword(pw.staff), role: "staff" },
      { name: "کاربر آزمایشی", phone: "09120000001", email: "user@cinemaplus.local", passwordHash: await hashPassword(pw.user), role: "user" },
      { name: "مهمان داخلی", phone: "09120000009", email: null, passwordHash: await hashPassword(`guest-${Math.random()}`), role: "user" },
    ])
    .returning();
  void admin;
  void staff;

  const now = new Date();
  const movieRows = await db
    .insert(movies)
    .values(
      MOVIES.map((m, i) => ({
        title: m.title,
        synopsis: m.synopsis,
        durationMin: m.durationMin,
        ageRating: m.ageRating,
        releaseStatus: m.status,
        releaseDate: new Date(now.getTime() + (m.status === "now" ? -(i + 1) * 5 : (i + 1) * 6) * 86_400_000),
        genres: m.genres,
        cast: m.cast.map((name) => ({ name, role: "بازیگر" })),
      })),
    )
    .returning();
  const nowMovies = movieRows.filter((m) => m.releaseStatus === "now");

  const [c1, c2] = await db
    .insert(cinemas)
    .values([
      { name: "سینما پلاس آزادی", city: "تهران", address: "تهران، میدان آزادی، مجتمع تجاری آزادی" },
      { name: "سینما پلاس ستاره", city: "تهران", address: "تهران، خیابان ولیعصر، نبش پارک ملت" },
    ])
    .returning();

  const base = {
    screenWidth: 12,
    screenHeight: 5.5,
    screenBottomY: 1,
    screenZ: 0,
    seatWidth: 0.55,
    seatPitchX: 0.6,
    rowPitchZ: 1.1,
    firstRowZ: 6,
    floorSlope: 0.03,
  };

  const { hallA, hallB } = await db.transaction(async (tx) => {
    const hallA = await createHall(
      tx,
      { ...base, cinemaId: c1.id, name: "سالن A", rows: 14, cols: 20, aisles: [{ afterCol: 10, width: 1.2 }], womenRowsCount: 4 },
      150_000,
    );
    const hallB = await createHall(
      tx,
      { ...base, cinemaId: c2.id, name: "سالن B", rows: 8, cols: 12, aisles: [{ afterCol: 6, width: 1.0 }], womenRowsCount: 2, screenWidth: 9, screenHeight: 4.2, firstRowZ: 5 },
      120_000,
    );
    for (const [h, weekend, peak] of [
      [hallA, 180_000, 200_000],
      [hallB, 150_000, 165_000],
    ] as const) {
      await tx.insert(prices).values([
        { hallId: h.id, seatType: "NORMAL", timeRule: "WEEKEND", amountToman: weekend, priority: 1 },
        { hallId: h.id, seatType: "WOMEN", timeRule: "WEEKEND", amountToman: weekend, priority: 1 },
        { hallId: h.id, seatType: "NORMAL", timeRule: "PEAK", amountToman: peak, priority: 2 },
        { hallId: h.id, seatType: "WOMEN", timeRule: "PEAK", amountToman: peak, priority: 2 },
      ]);
    }
    // صندلی‌های غیرفعال (خراب)
    const disabledA = [[3, 5], [9, 12], [14, 20]];
    for (const [r, c] of disabledA) {
      await tx.update(seats).set({ type: "DISABLED", isActive: false }).where(
        and(eq(seats.hallId, hallA.id), eq(seats.rowIndex, r), eq(seats.seatNumber, c)),
      );
    }
    return { hallA, hallB };
  });

  const rulesA = await db.select().from(prices).where(eq(prices.hallId, hallA.id));
  const rulesB = await db.select().from(prices).where(eq(prices.hallId, hallB.id));
  const seatsA = await db.select().from(seats).where(eq(seats.hallId, hallA.id));
  const seatsB = await db.select().from(seats).where(eq(seats.hallId, hallB.id));

  // سانس‌های ۷ روز آینده
  const slotsA: [number, number][] = [[12, 0], [15, 15], [18, 30], [21, 45]];
  const slotsB: [number, number][] = [[13, 0], [16, 0], [19, 0], [22, 0]];
  const today = tehranNowParts(now);
  const created: { id: number; hallId: number; startsAt: Date; hall: "A" | "B" }[] = [];
  for (let d = 0; d < 7; d++) {
    const day = new Date(Date.UTC(today.y, today.m - 1, today.d + d));
    for (const [hall, slots, hallSeats] of [
      ["A", slotsA, seatsA],
      ["B", slotsB, seatsB],
    ] as const) {
      const hallRow = hall === "A" ? hallA : hallB;
      for (let s = 0; s < slots.length; s++) {
        const startsAt = tehranToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), slots[s][0], slots[s][1]);
        if (startsAt.getTime() < now.getTime() + 30 * 60_000) continue;
        const movie = nowMovies[(d * 4 + s + (hall === "A" ? 0 : 3)) % nowMovies.length];
        const endsAt = new Date(startsAt.getTime() + movie.durationMin * 60_000);
        const [st] = await db.insert(showtimes).values({ movieId: movie.id, hallId: hallRow.id, startsAt, endsAt }).returning();
        await db.insert(showtimeSeats).values(
          hallSeats.map((x) => ({
            showtimeId: st.id,
            seatId: x.id,
            status: x.isActive && x.type !== "DISABLED" ? ("FREE" as const) : ("DISABLED" as const),
          })),
        );
        created.push({ id: st.id, hallId: hallRow.id, startsAt, hall });
      }
    }
  }

  async function paidBooking(
    st: { id: number; startsAt: Date; hall: "A" | "B" },
    userId: number,
    chosen: (typeof seatsA)[number][],
    customer: { name: string; phone: string },
    womenExtra: number,
  ) {
    const rules = st.hall === "A" ? rulesA : rulesB;
    const pink = chosen.filter((x) => x.type === "WOMEN").length;
    const women = Math.min(chosen.length, pink + womenExtra);
    const genders = assignGenders(chosen.map((x) => ({ id: x.id, type: x.type, rowIndex: x.rowIndex, colIndex: x.colIndex })), women);
    const items = chosen.map((x) => ({ seat: x, price: resolvePrice(rules, x, st.startsAt) }));
    const code = generateTrackingCode();
    const [b] = await db
      .insert(bookings)
      .values({
        userId,
        showtimeId: st.id,
        trackingCode: code,
        womenCount: women,
        menCount: chosen.length - women,
        totalSeats: chosen.length,
        totalAmountToman: items.reduce((s, i) => s + i.price, 0),
        status: "PAID",
        customerName: customer.name,
        customerPhone: customer.phone,
      })
      .returning();
    await db.insert(bookingItems).values(
      items.map((i) => ({ bookingId: b.id, seatId: i.seat.id, priceToman: i.price, genderAssigned: genders.get(i.seat.id) as "WOMAN" | "MAN" })),
    );
    for (const i of items) {
      await db
        .update(showtimeSeats)
        .set({ status: "BOOKED", bookingId: b.id })
        .where(and(eq(showtimeSeats.showtimeId, st.id), eq(showtimeSeats.seatId, i.seat.id)));
    }
    await db.insert(payments).values({
      bookingId: b.id,
      gateway: "mock",
      authority: `MOCK${code}${b.id}`.padEnd(28, "0").slice(0, 28),
      refId: `SEED${b.id}`,
      amountToman: b.totalAmountToman,
      status: "SUCCESS",
    });
    await db.insert(tickets).values({ bookingId: b.id, trackingCode: code, qrPayloadSigned: signQr(code) });
    return b;
  }

  // رزروهای نمونه برای نمایش صندلی‌های رزروشده
  const rand = rng(1404);
  for (const st of created.slice(0, 8)) {
    const hallSeats = st.hall === "A" ? seatsA : seatsB;
    const taken = new Set<number>();
    for (let g = 0; g < 6; g++) {
      const size = 2 + Math.floor(rand() * 3);
      const row = 1 + Math.floor(rand() * (st.hall === "A" ? 14 : 8));
      const rowSeats = hallSeats.filter((x) => x.rowIndex === row && x.isActive);
      const startIdx = Math.floor(rand() * Math.max(1, rowSeats.length - size));
      const chosen = rowSeats.slice(startIdx, startIdx + size).filter((x) => !taken.has(x.id));
      if (chosen.length < 1) continue;
      chosen.forEach((x) => taken.add(x.id));
      const hasPink = chosen.some((x) => x.type === "WOMEN");
      await paidBooking(st, guest.id, chosen, { name: "مهمان داخلی", phone: "09120000009" }, hasPink ? 0 : Math.floor(rand() * 2));
    }
  }

  // یک رزرو آماده برای کاربر آزمایشی
  const demo = created[1] ?? created[0];
  if (demo) {
    const hallSeats = demo.hall === "A" ? seatsA : seatsB;
    const free = await db.select().from(showtimeSeats).where(eq(showtimeSeats.showtimeId, demo.id));
    const freeIds = new Set(free.filter((f) => f.status === "FREE").map((f) => f.seatId));
    const chosen = hallSeats.filter((x) => x.rowIndex === 6 && freeIds.has(x.id)).slice(8, 10);
    if (chosen.length === 2) {
      await paidBooking(demo, user.id, chosen, { name: user.name, phone: user.phone }, 1);
    }
  }
}
