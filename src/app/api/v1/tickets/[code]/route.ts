import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { db } from "@/db";
import { bookings, tickets } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ApiError, api } from "@/lib/errors";
import { loadBookingDTO } from "@/lib/services/bookings";

export const dynamic = "force-dynamic";

export const GET = api<{ code: string }>(async (_req, { params }) => {
  const u = await requireUser();
  const code = params.code.toUpperCase();
  const [row] = await db
    .select({ t: tickets, b: bookings })
    .from(tickets)
    .innerJoin(bookings, eq(tickets.bookingId, bookings.id))
    .where(eq(tickets.trackingCode, code));
  if (!row || (row.b.userId !== u.id && u.role === "user")) throw new ApiError(404, "NOT_FOUND", "بلیت یافت نشد");
  const booking = await loadBookingDTO(row.b.id);
  const qrDataUrl = await QRCode.toDataURL(row.t.qrPayloadSigned, { margin: 1, width: 300, errorCorrectionLevel: "M" });
  return NextResponse.json({
    ticket: {
      trackingCode: row.t.trackingCode,
      qrPayload: row.t.qrPayloadSigned,
      qrDataUrl,
      issuedAt: row.t.issuedAt.toISOString(),
      usedAt: row.t.usedAt ? row.t.usedAt.toISOString() : null,
    },
    booking,
  });
});
