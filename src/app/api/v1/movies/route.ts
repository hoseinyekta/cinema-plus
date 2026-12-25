import { NextResponse } from "next/server";
import { and, desc, ilike, isNull, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { movies } from "@/db/schema";
import { api, parseQuery } from "@/lib/errors";
import { toMovieDTO } from "@/lib/services/movies";

export const dynamic = "force-dynamic";

const q = z.object({
  status: z.enum(["now", "upcoming"]).optional(),
  q: z.string().trim().max(100).optional(),
  genre: z.string().trim().max(50).optional(),
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(50).default(12),
});

export const GET = api(async (req) => {
  const p = parseQuery(req, q);
  const conds = [isNull(movies.deletedAt)];
  if (p.status) conds.push(eq(movies.releaseStatus, p.status));
  if (p.q) conds.push(ilike(movies.title, `%${p.q.replace(/[%_]/g, "\\$&")}%`));
  if (p.genre) conds.push(sql`${p.genre} = ANY(${movies.genres})`);
  const where = and(...conds);
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(movies).where(where);
  const rows = await db
    .select()
    .from(movies)
    .where(where)
    .orderBy(desc(movies.releaseDate), desc(movies.id))
    .limit(p.size)
    .offset((p.page - 1) * p.size);
  return NextResponse.json({ items: rows.map(toMovieDTO), page: p.page, size: p.size, total: count });
});
