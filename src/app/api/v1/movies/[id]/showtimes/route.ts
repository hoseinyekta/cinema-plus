import { NextResponse } from "next/server";
import { and, asc, eq, gt, gte, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cinemas, halls, showtimes } from "@/db/schema";
import { ApiError, api, intParam, parseQuery } from "@/lib/errors";
import { tehranDayRange } from "@/lib/time";

export const dynamic = "force-dynamic";

const q = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "تاریخ باید به قالب YYYY-MM-DD باشد").optional(),
  cinemaId: z.coerce.number().int().positive().optional(),
});

export const GET = api<{ id: string }>(async (req, { params }) => {
  const movieId = intParam(params.id);
  const p = parseQuery(req, q);
  const conds = [eq(showtimes.movieId, movieId), eq(showtimes.status, "SCHEDULED"), gt(showtimes.startsAt, new Date())];
  if (p.date) {
    const r = tehranDayRange(p.date);
    if (!r) throw new ApiError(422, "VALIDATION", "تاریخ نامعتبر است");
    conds.push(gte(showtimes.startsAt, r.from), lt(showtimes.startsAt, r.to));
  }
  if (p.cinemaId) conds.push(eq(halls.cinemaId, p.cinemaId));
  const rows = await db
    .select({
      id: showtimes.id,
      startsAt: showtimes.startsAt,
      endsAt: showtimes.endsAt,
      hallId: halls.id,
      hallName: halls.name,
      cinemaId: cinemas.id,
      cinemaName: cinemas.name,
      city: cinemas.city,
      freeSeats: sql<number>`(select count(*)::int from showtime_seats ss where ss.showtime_id = ${showtimes.id} and (ss.status = 'FREE' or (ss.status = 'HELD' and ss.hold_expires_at <= now())))`,
      fromPrice: sql<number | null>`(select min(p.amount_toman) from prices p where p.hall_id = ${showtimes.hallId})`,
    })
    .from(showtimes)
    .innerJoin(halls, eq(showtimes.hallId, halls.id))
    .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id))
    .where(and(...conds))
    .orderBy(asc(showtimes.startsAt))
    .limit(200);
  return NextResponse.json({
    items: rows.map((r) => ({ ...r, startsAt: r.startsAt.toISOString(), endsAt: r.endsAt.toISOString() })),
    page: 1,
    size: 200,
    total: rows.length,
  });
});
