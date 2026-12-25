import { NextResponse } from "next/server";
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { bookings, movies, showtimes } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { api, parseQuery } from "@/lib/errors";
import { isoDateTehran, tehranDayRange } from "@/lib/time";

export const dynamic = "force-dynamic";

const q = z.object({ days: z.coerce.number().int().min(1).max(365).default(7) });

export const GET = api(async (req) => {
  await requireUser(["admin"]);
  const { days } = parseQuery(req, q);
  const now = new Date();
  const todayRange = tehranDayRange(isoDateTehran(now))!;
  const rangeFrom = new Date(todayRange.from.getTime() - (days - 1) * 86_400_000);

  const sums = {
    tickets: sql<number>`coalesce(sum(${bookings.totalSeats}), 0)::int`,
    revenue: sql<number>`coalesce(sum(${bookings.totalAmountToman}), 0)::float8`,
    count: sql<number>`count(*)::int`,
  };
  const paid = eq(bookings.status, "PAID");
  const [today] = await db
    .select(sums)
    .from(bookings)
    .where(and(paid, gte(bookings.createdAt, todayRange.from), lt(bookings.createdAt, todayRange.to)));
  const [range] = await db.select(sums).from(bookings).where(and(paid, gte(bookings.createdAt, rangeFrom)));
  const byMovie = await db
    .select({
      movieId: movies.id,
      title: movies.title,
      tickets: sums.tickets,
      revenue: sums.revenue,
    })
    .from(bookings)
    .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
    .innerJoin(movies, eq(showtimes.movieId, movies.id))
    .where(and(paid, gte(bookings.createdAt, rangeFrom)))
    .groupBy(movies.id, movies.title)
    .orderBy(desc(sql`sum(${bookings.totalSeats})`))
    .limit(10);
  const day = sql<string>`to_char(${bookings.createdAt} at time zone 'Asia/Tehran', 'YYYY-MM-DD')`;
  const daily = await db
    .select({ date: day, tickets: sums.tickets, revenue: sums.revenue })
    .from(bookings)
    .where(and(paid, gte(bookings.createdAt, rangeFrom)))
    .groupBy(day)
    .orderBy(day);
  return NextResponse.json({ days, today, range, topMovies: byMovie, daily });
});
