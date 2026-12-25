import { NextResponse } from "next/server";
import { and, eq, gt, inArray, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { seats, showtimeSeats, showtimes } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { ApiError, api, intParam, parseBody } from "@/lib/errors";

export const dynamic = "force-dynamic";

const schema = z.object({
  x: z.number().min(-50).max(50).optional(),
  y: z.number().min(-5).max(30).optional(),
  z: z.number().min(-10).max(80).optional(),
  type: z.enum(["NORMAL", "WOMEN", "VIP", "DISABLED"]).optional(),
  isActive: z.boolean().optional(),
});

export const PATCH = api<{ id: string }>(async (req, { params }) => {
  const admin = await requireUser(["admin"]);
  const id = intParam(params.id);
  const body = await parseBody(req, schema);
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(seats).where(eq(seats.id, id)).for("update");
    if (!before) throw new ApiError(404, "NOT_FOUND", "صندلی یافت نشد");
    const patch: Partial<typeof seats.$inferInsert> = {};
    if (body.x !== undefined) patch.x = body.x;
    if (body.y !== undefined) patch.y = body.y;
    if (body.z !== undefined) patch.z = body.z;
    if (body.type !== undefined) {
      patch.type = body.type;
      if (body.type === "DISABLED") patch.isActive = false;
      else if (before.type === "DISABLED" && body.isActive === undefined) patch.isActive = true;
    }
    if (body.isActive !== undefined) patch.isActive = body.type === "DISABLED" ? false : body.isActive;
    if (!Object.keys(patch).length) throw new ApiError(422, "VALIDATION", "هیچ فیلدی برای ویرایش ارسال نشده است");
    const [after] = await tx.update(seats).set(patch).where(eq(seats.id, id)).returning();

    // همگام‌سازی وضعیت صندلی در سانس‌های آینده؛ صندلی‌های BOOKED هرگز تغییر نمی‌کنند
    if (patch.isActive !== undefined) {
      const future = tx
        .select({ id: showtimes.id })
        .from(showtimes)
        .where(and(gt(showtimes.startsAt, new Date()), eq(showtimes.hallId, before.hallId)));
      if (after.isActive) {
        await tx
          .update(showtimeSeats)
          .set({ status: "FREE", version: sql`${showtimeSeats.version} + 1` })
          .where(
            and(eq(showtimeSeats.seatId, id), eq(showtimeSeats.status, "DISABLED"), inArray(showtimeSeats.showtimeId, future)),
          );
      } else {
        await tx
          .update(showtimeSeats)
          .set({
            status: "DISABLED",
            holdUserId: null,
            holdExpiresAt: null,
            version: sql`${showtimeSeats.version} + 1`,
          })
          .where(
            and(
              eq(showtimeSeats.seatId, id),
              inArray(showtimeSeats.showtimeId, future),
              or(eq(showtimeSeats.status, "FREE"), and(eq(showtimeSeats.status, "HELD"), lte(showtimeSeats.holdExpiresAt, new Date()))),
            ),
          );
      }
    }
    await audit(tx, { actorId: admin.id, action: "UPDATE", entity: "seat", entityId: id, before, after });
    return NextResponse.json(after);
  });
});
