import { NextResponse } from "next/server";
import { and, desc, eq, gt, gte, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cinemas, halls, movies, seats, showtimeSeats, showtimes } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { ApiError, api, parseBody, parseQuery } from "@/lib/errors";
import { tehranDayRange } from "@/lib/time";

export const dynamic = "force-dynamic";

const CLEANUP_MIN = 15;

const q = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(20),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  movieId: z.coerce.number().int().positive().optional(),
  hallId: z.coerce.number().int().positive().optional(),
});

export const GET = api(async (req) => {
  await requireUser(["admin"]);
  const p = parseQuery(req, q);
  const conds = [];
  if (p.date) {
    const r = tehranDayRange(p.date);
    if (r) conds.push(gte(showtimes.startsAt, r.from), lt(showtimes.startsAt, r.to));
  } else conds.push(gt(showtimes.endsAt, new Date(Date.now() - 86_400_000)));
  if (p.movieId) conds.push(eq(showtimes.movieId, p.movieId));
  if (p.hallId) conds.push(eq(showtimes.hallId, p.hallId));
  const where = and(...conds);
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(showtimes).where(where);
  const rows = await db
    .select({
      id: showtimes.id,
      startsAt: showtimes.startsAt,
      endsAt: showtimes.endsAt,
      status: showtimes.status,
      movieTitle: movies.title,
      hallId: halls.id,
      hallName: halls.name,
      cinemaName: cinemas.name,
      booked: sql<number>`(select count(*)::int from showtime_seats ss where ss.showtime_id = ${showtimes.id} and ss.status = 'BOOKED')`,
    })
    .from(showtimes)
    .innerJoin(movies, eq(showtimes.movieId, movies.id))
    .innerJoin(halls, eq(showtimes.hallId, halls.id))
    .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id))
    .where(where)
    .orderBy(desc(showtimes.startsAt))
    .limit(p.size)
    .offset((p.page - 1) * p.size);
  return NextResponse.json({
    items: rows.map((r) => ({ ...r, startsAt: r.startsAt.toISOString(), endsAt: r.endsAt.toISOString() })),
    page: p.page,
    size: p.size,
    total: count,
  });
});

const schema = z.object({
  movieId: z.number().int().positive(),
  hallId: z.number().int().positive(),
  startsAt: z.string().datetime({ offset: true, message: "زمان شروع سانس نامعتبر است" }),
});

export const POST = api(async (req) => {
  const admin = await requireUser(["admin"]);
  const body = await parseBody(req, schema);
  const startsAt = new Date(body.startsAt);
  if (startsAt <= new Date()) throw new ApiError(422, "VALIDATION", "زمان سانس باید در آینده باشد");
  return db.transaction(async (tx) => {
    const [movie] = await tx.select().from(movies).where(eq(movies.id, body.movieId));
    if (!movie || movie.deletedAt) throw new ApiError(404, "NOT_FOUND", "فیلم یافت نشد");
    const [hall] = await tx.select().from(halls).where(eq(halls.id, body.hallId));
    if (!hall) throw new ApiError(404, "NOT_FOUND", "سالن یافت نشد");
    // قفل سطح سالن برای جلوگیری از ثبت هم‌زمان سانس‌های متداخل
    await tx.execute(sql`select pg_advisory_xact_lock(${hall.id})`);
    const endsAt = new Date(startsAt.getTime() + movie.durationMin * 60_000);
    const pad = CLEANUP_MIN * 60_000;
    const clash = await tx
      .select({ id: showtimes.id, startsAt: showtimes.startsAt, endsAt: showtimes.endsAt })
      .from(showtimes)
      .where(
        and(
          eq(showtimes.hallId, hall.id),
          ne(showtimes.status, "CANCELLED"),
          lt(showtimes.startsAt, new Date(endsAt.getTime() + pad)),
          gt(showtimes.endsAt, new Date(startsAt.getTime() - pad)),
        ),
      );
    if (clash.length) {
      throw new ApiError(409, "SHOWTIME_OVERLAP", `این سانس با سانس دیگری در همین سالن تداخل دارد (با احتساب ${CLEANUP_MIN} دقیقه پاک‌سازی)`, {
        showtimeIds: clash.map((c) => c.id),
      });
    }
    const [st] = await tx.insert(showtimes).values({ movieId: movie.id, hallId: hall.id, startsAt, endsAt }).returning();
    const hallSeats = await tx.select().from(seats).where(eq(seats.hallId, hall.id));
    for (let i = 0; i < hallSeats.length; i += 500) {
      await tx.insert(showtimeSeats).values(
        hallSeats.slice(i, i + 500).map((s) => ({
          showtimeId: st.id,
          seatId: s.id,
          status: s.isActive && s.type !== "DISABLED" ? ("FREE" as const) : ("DISABLED" as const),
        })),
      );
    }
    await audit(tx, { actorId: admin.id, action: "CREATE", entity: "showtime", entityId: st.id, after: st });
    return NextResponse.json({ ...st, startsAt: st.startsAt.toISOString(), endsAt: st.endsAt.toISOString() }, { status: 201 });
  });
});
