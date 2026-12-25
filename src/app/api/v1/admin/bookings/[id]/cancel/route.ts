import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { api, intParam, parseBody } from "@/lib/errors";
import { cancelBookingByAdmin } from "@/lib/services/bookings";

export const dynamic = "force-dynamic";

const schema = z.object({ reason: z.string().trim().min(3, "دلیل لغو الزامی است (حداقل ۳ نویسه)").max(500) });

export const POST = api<{ id: string }>(async (req, { params }) => {
  const admin = await requireUser(["admin"]);
  const { reason } = await parseBody(req, schema);
  return NextResponse.json(await cancelBookingByAdmin(admin.id, intParam(params.id), reason));
});
