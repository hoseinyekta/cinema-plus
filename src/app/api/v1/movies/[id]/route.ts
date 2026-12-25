import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { movies } from "@/db/schema";
import { ApiError, api, intParam } from "@/lib/errors";
import { toMovieDTO } from "@/lib/services/movies";

export const dynamic = "force-dynamic";

export const GET = api<{ id: string }>(async (_req, { params }) => {
  const id = intParam(params.id);
  const [m] = await db.select().from(movies).where(and(eq(movies.id, id), isNull(movies.deletedAt)));
  if (!m) throw new ApiError(404, "NOT_FOUND", "فیلم یافت نشد");
  return NextResponse.json(toMovieDTO(m));
});
