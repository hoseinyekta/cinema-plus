import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ApiError, api, intParam } from "@/lib/errors";
import { loadBookingDTO } from "@/lib/services/bookings";

export const dynamic = "force-dynamic";

export const GET = api<{ id: string }>(async (_req, { params }) => {
  const u = await requireUser();
  const id = intParam(params.id);
  const [b] = await db.select({ userId: bookings.userId }).from(bookings).where(eq(bookings.id, id));
  if (!b || (b.userId !== u.id && u.role !== "admin")) throw new ApiError(404, "NOT_FOUND", "رزرو یافت نشد");
  return NextResponse.json(await loadBookingDTO(id));
});
