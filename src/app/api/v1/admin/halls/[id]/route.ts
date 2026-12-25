import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { hallAisles, halls, seats } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { ApiError, api, intParam, parseBody } from "@/lib/errors";
import { round3, seatPosition } from "@/lib/geometry";
import { applyWomenRows, countActiveShowtimes } from "@/lib/services/halls";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  womenRowsCount: z.number().int().min(0).optional(),
  screenWidth: z.number().min(2).max(40).optional(),
  screenHeight: z.number().min(1).max(15).optional(),
  screenBottomY: z.number().min(0).max(5).optional(),
  screenZ: z.number().min(-5).max(5).optional(),
  seatPitchX: z.number().min(0.4).max(1.5).optional(),
  rowPitchZ: z.number().min(0.7).max(2.5).optional(),
  firstRowZ: z.number().min(2).max(20).optional(),
  floorSlope: z.number().min(0).max(0.2).optional(),
  confirm: z.boolean().optional(),
});

export const PATCH = api<{ id: string }>(async (req, { params }) => {
  const admin = await requireUser(["admin"]);
  const id = intParam(params.id);
  const { confirm, ...patch } = await parseBody(req, schema);
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(halls).where(eq(halls.id, id)).for("update");
    if (!before) throw new ApiError(404, "NOT_FOUND", "سالن یافت نشد");
    if (patch.womenRowsCount != null && patch.womenRowsCount > before.rowsCount) {
      throw new ApiError(422, "VALIDATION", "تعداد ردیف‌های خانم‌ها از تعداد ردیف‌ها بیشتر است");
    }
    const womenChanged = patch.womenRowsCount != null && patch.womenRowsCount !== before.womenRowsCount;
    if (womenChanged) {
      const active = await countActiveShowtimes(id);
      if (active > 0 && !confirm) {
        throw new ApiError(
          409,
          "CONFIRM_REQUIRED",
          `این سالن ${active} سانس فعال دارد. تغییر ردیف‌های خانم‌ها روی صندلی‌های رزروشده اثری ندارد؛ برای ادامه تأیید کنید.`,
          { activeShowtimes: active },
        );
      }
    }
    const geometryChanged = ["seatPitchX", "rowPitchZ", "firstRowZ", "floorSlope"].some((k) => k in patch);
    const values = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    const [after] = Object.keys(values).length
      ? await tx.update(halls).set(values).where(eq(halls.id, id)).returning()
      : [before];
    if (womenChanged) await applyWomenRows(tx, id, after.rowsCount, after.womenRowsCount, admin.id);
    if (geometryChanged) {
      const aisles = await tx.select().from(hallAisles).where(eq(hallAisles.hallId, id));
      const all = await tx.select().from(seats).where(eq(seats.hallId, id));
      for (const s of all) {
        const p = seatPosition(after, aisles, after.colsCount, s.rowIndex, s.colIndex);
        await tx.update(seats).set({ x: round3(p.x), y: round3(p.y), z: round3(p.z) }).where(eq(seats.id, s.id));
      }
    }
    await audit(tx, { actorId: admin.id, action: "UPDATE", entity: "hall", entityId: id, before, after });
    return NextResponse.json(after);
  });
});

export const DELETE = api<{ id: string }>(async (_req, { params }) => {
  const admin = await requireUser(["admin"]);
  const id = intParam(params.id);
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(halls).where(eq(halls.id, id)).for("update");
    if (!before) throw new ApiError(404, "NOT_FOUND", "سالن یافت نشد");
    await tx.delete(halls).where(eq(halls.id, id));
    await audit(tx, { actorId: admin.id, action: "DELETE", entity: "hall", entityId: id, before });
  });
  return NextResponse.json({ ok: true });
});
