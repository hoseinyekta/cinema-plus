import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookingItems, bookings, payments, showtimeSeats, tickets } from "@/db/schema";
import { ApiError } from "@/lib/errors";
import { getGateway } from "@/lib/payments/gateway";
import { releaseSeatsOfBooking } from "@/lib/services/holds";
import { signQr } from "@/lib/tickets";

export async function startPayment(userId: number, bookingId: number, origin: string) {
  const [b] = await db.select().from(bookings).where(eq(bookings.id, bookingId));
  if (!b || b.userId !== userId) throw new ApiError(404, "NOT_FOUND", "رزرو یافت نشد");
  if (b.status !== "PENDING") throw new ApiError(409, "BOOKING_NOT_PENDING", "این رزرو قابل پرداخت نیست");
  if (!b.expiresAt || b.expiresAt <= new Date()) {
    throw new ApiError(409, "HOLD_EXPIRED", "مهلت پرداخت این رزرو تمام شده است");
  }
  const gw = getGateway();
  let res;
  try {
    res = await gw.request({
      amountToman: b.totalAmountToman,
      bookingId: b.id,
      callbackUrl: `${origin}/api/v1/payments/callback`,
      description: `رزرو بلیت ${b.trackingCode}`,
    });
  } catch (e) {
    throw new ApiError(502, "GATEWAY_ERROR", e instanceof Error ? e.message : "خطا در اتصال به درگاه پرداخت");
  }
  await db.insert(payments).values({
    bookingId: b.id,
    gateway: gw.name,
    authority: res.authority,
    amountToman: b.totalAmountToman,
    status: "INIT",
  });
  return { payUrl: res.payUrl, authority: res.authority, gateway: gw.name };
}

export interface ConfirmResult {
  ok: boolean;
  bookingId?: number;
  trackingCode?: string;
  reason?: "NOT_FOUND" | "PAYMENT_FAILED" | "REFUND_REQUIRED";
}

/**
 * تأیید پرداخت (Idempotent): قفل ردیف رزرو و پرداخت، بررسی مجدد وضعیت در تراکنش
 * پرداخت/بلیت تکراری ساخته نمی‌شود.
 */
export async function confirmPayment(authority: string, statusParam: string): Promise<ConfirmResult> {
  const [pay] = await db.select().from(payments).where(eq(payments.authority, authority));
  if (!pay) return { ok: false, reason: "NOT_FOUND" };
  const [bk0] = await db.select().from(bookings).where(eq(bookings.id, pay.bookingId));
  if (pay.status === "SUCCESS") return { ok: true, bookingId: bk0.id, trackingCode: bk0.trackingCode };

  let verified: { ok: boolean; refId?: string; raw?: unknown } = { ok: false };
  if (statusParam.toUpperCase() === "OK") {
    try {
      verified = await getGateway(pay.gateway).verify({ authority, amountToman: pay.amountToman });
    } catch (e) {
      console.error("[payment] verify failed", e);
    }
  }

  return db.transaction(async (tx): Promise<ConfirmResult> => {
    const [bk] = await tx.select().from(bookings).where(eq(bookings.id, pay.bookingId)).for("update");
    const [p] = await tx.select().from(payments).where(eq(payments.id, pay.id)).for("update");
    if (p.status === "SUCCESS") return { ok: true, bookingId: bk.id, trackingCode: bk.trackingCode };

    if (!verified.ok) {
      if (p.status === "INIT") await tx.update(payments).set({ status: "FAILED" }).where(eq(payments.id, p.id));
      if (bk.status === "PENDING") {
        await releaseSeatsOfBooking(tx, bk.id);
        await tx
          .update(bookings)
          .set({ status: "CANCELLED", cancelReason: "پرداخت ناموفق یا لغو شد" })
          .where(eq(bookings.id, bk.id));
      }
      return { ok: false, bookingId: bk.id, reason: "PAYMENT_FAILED" };
    }

    if (bk.status === "PAID") {
      await tx
        .update(payments)
        .set({ status: "SUCCESS", refId: verified.refId ?? null, rawPayload: (verified.raw ?? null) as never })
        .where(eq(payments.id, p.id));
      return { ok: true, bookingId: bk.id, trackingCode: bk.trackingCode };
    }

    const refund = async (): Promise<ConfirmResult> => {
      await tx
        .update(payments)
        .set({ status: "REFUND_REQUIRED", refId: verified.refId ?? null, rawPayload: (verified.raw ?? null) as never })
        .where(eq(payments.id, p.id));
      return { ok: false, bookingId: bk.id, reason: "REFUND_REQUIRED" };
    };
    if (bk.status === "CANCELLED") return refund();

    const items = await tx.select().from(bookingItems).where(eq(bookingItems.bookingId, bk.id));
    const seatIds = items.map((i) => i.seatId);
    const rows = await tx
      .select()
      .from(showtimeSeats)
      .where(and(eq(showtimeSeats.showtimeId, bk.showtimeId), inArray(showtimeSeats.seatId, seatIds)))
      .orderBy(showtimeSeats.id)
      .for("update");
    const now = new Date();
    const usable =
      rows.length === seatIds.length &&
      rows.every((r) => {
        if (r.status === "BOOKED" || r.status === "DISABLED") return false;
        return !(r.status === "HELD" && r.holdUserId !== bk.userId && r.holdExpiresAt && r.holdExpiresAt > now);
      });
    if (!usable) return refund();

    await tx
      .update(showtimeSeats)
      .set({
        status: "BOOKED",
        bookingId: bk.id,
        holdUserId: null,
        holdExpiresAt: null,
        holdWomen: null,
        holdMen: null,
        version: sql`${showtimeSeats.version} + 1`,
      })
      .where(inArray(showtimeSeats.id, rows.map((r) => r.id)));
    await tx
      .update(bookings)
      .set({ status: "PAID", expiresAt: null, cancelReason: null })
      .where(eq(bookings.id, bk.id));
    await tx
      .update(payments)
      .set({ status: "SUCCESS", refId: verified.refId ?? null, rawPayload: (verified.raw ?? null) as never })
      .where(eq(payments.id, p.id));
    await tx
      .insert(tickets)
      .values({ bookingId: bk.id, trackingCode: bk.trackingCode, qrPayloadSigned: signQr(bk.trackingCode) })
      .onConflictDoNothing();
    return { ok: true, bookingId: bk.id, trackingCode: bk.trackingCode };
  });
}
