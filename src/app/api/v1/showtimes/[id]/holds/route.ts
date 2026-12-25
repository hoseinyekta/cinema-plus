import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { api, intParam, parseBody, rateLimit } from "@/lib/errors";
import { createHold, releaseHolds } from "@/lib/services/holds";

export const dynamic = "force-dynamic";

const schema = z.object({
  seatIds: z.array(z.number().int().positive()).min(1, "حداقل یک صندلی انتخاب کنید").max(50, "حداکثر ۵۰ صندلی"),
  women: z.number().int().min(0, "تعداد خانم‌ها نمی‌تواند منفی باشد"),
  men: z.number().int().min(0, "تعداد آقایان نمی‌تواند منفی باشد"),
});

export const POST = api<{ id: string }>(async (req, { params }) => {
  const u = await requireUser();
  rateLimit(req, "holds", 60, 60_000);
  const showtimeId = intParam(params.id);
  const body = await parseBody(req, schema);
  const r = await createHold(u.id, showtimeId, body.seatIds, body.women, body.men);
  return NextResponse.json(r, { status: 201 });
});

export const DELETE = api<{ id: string }>(async (_req, { params }) => {
  const u = await requireUser();
  const released = await releaseHolds(u.id, intParam(params.id));
  return NextResponse.json({ released });
});
