import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { api, appOrigin, intParam, rateLimit } from "@/lib/errors";
import { startPayment } from "@/lib/services/payments";

export const dynamic = "force-dynamic";

export const POST = api<{ bookingId: string }>(async (req, { params }) => {
  const u = await requireUser();
  rateLimit(req, "pay-start", 20, 60_000);
  const r = await startPayment(u.id, intParam(params.bookingId), appOrigin(req));
  return NextResponse.json(r);
});
