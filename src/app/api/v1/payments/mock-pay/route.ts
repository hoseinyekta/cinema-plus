import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { payments } from "@/db/schema";
import { ApiError, appOrigin, errorResponse } from "@/lib/errors";

export const dynamic = "force-dynamic";

/** فقط برای درگاه Sandbox/Mock؛ نتیجه پرداخت را ثبت و کاربر را به Callback می‌فرستد */
export async function POST(req: NextRequest) {
  try {
    if ((process.env.PAYMENT_GATEWAY ?? "mock") !== "mock") throw new ApiError(404, "NOT_FOUND", "یافت نشد");
    const form = await req.formData();
    const authority = String(form.get("authority") ?? "");
    const result = String(form.get("result") ?? "cancel");
    if (!/^MOCK[0-9A-F]{24}$/.test(authority)) throw new ApiError(400, "BAD_AUTHORITY", "شناسه پرداخت نامعتبر است");
    if (result === "pay") {
      await db
        .update(payments)
        .set({ rawPayload: { mockPaid: true, at: new Date().toISOString() } })
        .where(and(eq(payments.authority, authority), eq(payments.status, "INIT")));
    }
    const origin = appOrigin(req);
    return NextResponse.redirect(
      `${origin}/api/v1/payments/callback?authority=${authority}&status=${result === "pay" ? "OK" : "NOK"}`,
      303,
    );
  } catch (e) {
    return errorResponse(e);
  }
}
