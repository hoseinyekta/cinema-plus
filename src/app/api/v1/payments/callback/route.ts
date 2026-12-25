import { NextRequest, NextResponse } from "next/server";
import { appOrigin } from "@/lib/errors";
import { confirmPayment } from "@/lib/services/payments";

export const dynamic = "force-dynamic";

/** Callback درگاه؛ Idempotent: فراخوانی تکراری فقط به همان بلیت هدایت می‌کند */
export async function GET(req: NextRequest) {
  const origin = appOrigin(req);
  const sp = new URL(req.url).searchParams;
  const authority = sp.get("authority") ?? sp.get("Authority") ?? "";
  const status = sp.get("status") ?? sp.get("Status") ?? "NOK";
  try {
    const r = await confirmPayment(authority, status);
    if (r.ok && r.trackingCode) return NextResponse.redirect(`${origin}/ticket/${r.trackingCode}`, 303);
    return NextResponse.redirect(`${origin}/payment-result?status=failed&reason=${r.reason ?? "UNKNOWN"}`, 303);
  } catch (e) {
    console.error("[payment] callback error", e);
    return NextResponse.redirect(`${origin}/payment-result?status=failed&reason=ERROR`, 303);
  }
}
