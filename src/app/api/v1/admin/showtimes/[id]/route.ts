import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, showtimes } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { ApiError, api, intParam } from "@/lib/errors";

export const dynamic = "force-dynamic";

export const DELETE = api<{ id: string }>(async (_req, { params }) => {
  const admin = await requireUser(["admin"]);
  const id = intParam(params.id);
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(showtimes).where(eq(showtimes.id, id)).for("update");
    if (!before) throw new ApiError(404, "NOT_FOUND", "سانس یافت نشد");
    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(bookings)
      .where(eq(bookings.showtimeId, id));
    if (count > 0) {
      throw new ApiError(409, "HAS_BOOKINGS", "این سانس رزرو دارد؛ ابتدا رزروها را لغو کنید یا سانس را نگه دارید");
    }
    await tx.delete(showtimes).where(eq(showtimes.id, id));
    await audit(tx, { actorId: admin.id, action: "DELETE", entity: "showtime", entityId: id, before });
  });
  return NextResponse.json({ ok: true });
});
