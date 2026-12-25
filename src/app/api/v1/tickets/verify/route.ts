import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { bookings, tickets } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { api, parseBody, rateLimit } from "@/lib/errors";
import { loadBookingDTO } from "@/lib/services/bookings";
import { verifyQr } from "@/lib/tickets";

export const dynamic = "force-dynamic";

const schema = z
  .object({
    payload: z.string().trim().max(100).optional(),
    trackingCode: z.string().trim().toUpperCase().max(10).optional(),
    markUsed: z.boolean().optional(),
  })
  .refine((v) => v.payload || v.trackingCode, { message: "محتوای QR یا کد رهگیری را وارد کنید" });

export const POST = api(async (req) => {
  await requireUser(["staff", "admin"]);
  rateLimit(req, "verify", 120, 60_000);
  const body = await parseBody(req, schema);
  let code = body.trackingCode;
  let signatureChecked = false;
  if (body.payload) {
    const v = verifyQr(body.payload);
    if (!v.valid || !v.trackingCode) {
      return NextResponse.json({ valid: false, reason: "BAD_SIGNATURE", message: "امضای QR نامعتبر است" });
    }
    code = v.trackingCode;
    signatureChecked = true;
  }
  const [row] = await db
    .select({ t: tickets, b: bookings })
    .from(tickets)
    .innerJoin(bookings, eq(tickets.bookingId, bookings.id))
    .where(eq(tickets.trackingCode, code ?? ""));
  if (!row) return NextResponse.json({ valid: false, reason: "NOT_FOUND", message: "بلیتی با این کد یافت نشد" });
  if (row.b.status !== "PAID") {
    return NextResponse.json({ valid: false, reason: "NOT_PAID", message: "این رزرو معتبر نیست (لغو یا پرداخت‌نشده)" });
  }
  let usedAt = row.t.usedAt;
  let alreadyUsed = !!usedAt;
  if (body.markUsed && !usedAt) {
    const [upd] = await db
      .update(tickets)
      .set({ usedAt: new Date() })
      .where(and(eq(tickets.id, row.t.id), isNull(tickets.usedAt)))
      .returning();
    if (upd) usedAt = upd.usedAt;
    else alreadyUsed = true;
  }
  return NextResponse.json({
    valid: true,
    signatureChecked,
    alreadyUsed,
    usedAt: usedAt ? usedAt.toISOString() : null,
    booking: await loadBookingDTO(row.b.id),
  });
});
