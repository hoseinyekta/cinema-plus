import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cinemas, halls } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { api, parseBody } from "@/lib/errors";
import { createHall } from "@/lib/services/halls";

export const dynamic = "force-dynamic";

const num = (min: number, max: number, def: number) => z.number().min(min).max(max).default(def);

const schema = z
  .object({
    cinemaId: z.number().int().positive(),
    name: z.string().trim().min(1, "نام سالن الزامی است").max(100),
    rows: z.number().int().min(1, "حداقل یک ردیف").max(30, "حداکثر ۳۰ ردیف"),
    cols: z.number().int().min(1, "حداقل یک ستون").max(40, "حداکثر ۴۰ ستون"),
    aisles: z
      .array(z.object({ afterCol: z.number().int().min(1), width: z.number().min(0.3).max(4) }))
      .max(6)
      .default([]),
    womenRowsCount: z.number().int().min(0).default(4),
    screenWidth: num(2, 40, 12),
    screenHeight: num(1, 15, 5.5),
    screenBottomY: num(0, 5, 1),
    screenZ: num(-5, 5, 0),
    seatWidth: num(0.3, 1, 0.55),
    seatPitchX: num(0.4, 1.5, 0.6),
    rowPitchZ: num(0.7, 2.5, 1.1),
    firstRowZ: num(2, 20, 6),
    floorSlope: num(0, 0.2, 0.03),
    defaultPriceToman: z.number().int().min(0).max(10_000_000).default(150_000),
  })
  .superRefine((v, ctx) => {
    if (v.womenRowsCount > v.rows) {
      ctx.addIssue({ code: "custom", message: "تعداد ردیف‌های خانم‌ها از تعداد ردیف‌ها بیشتر است", path: ["womenRowsCount"] });
    }
    for (const a of v.aisles) {
      if (a.afterCol >= v.cols) {
        ctx.addIssue({ code: "custom", message: "شماره ستون راهرو باید کمتر از تعداد ستون‌ها باشد", path: ["aisles"] });
      }
    }
  });

export const GET = api(async () => {
  await requireUser(["admin"]);
  const rows = await db
    .select({ h: halls, cinemaName: cinemas.name })
    .from(halls)
    .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id))
    .orderBy(halls.cinemaId, halls.id);
  return NextResponse.json({
    items: rows.map((r) => ({ ...r.h, cinemaName: r.cinemaName })),
    page: 1,
    size: rows.length,
    total: rows.length,
  });
});

export const POST = api(async (req) => {
  const admin = await requireUser(["admin"]);
  const { defaultPriceToman, ...spec } = await parseBody(req, schema);
  const hall = await db.transaction(async (tx) => {
    const h = await createHall(tx, spec, defaultPriceToman);
    await audit(tx, { actorId: admin.id, action: "CREATE", entity: "hall", entityId: h.id, after: { ...spec } });
    return h;
  });
  return NextResponse.json(hall, { status: 201 });
});
