import { z } from "zod";
import { db } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { api, parseQuery } from "@/lib/errors";
import { exportBookings } from "@/lib/services/admin-bookings";

export const dynamic = "force-dynamic";

const q = z.object({
  format: z.enum(["csv"]).default("csv"),
  q: z.string().trim().max(100).optional(),
  status: z.enum(["PENDING", "PAID", "CANCELLED", "EXPIRED"]).optional(),
});

function cell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // جلوگیری از CSV Injection
  return `"${s.replace(/"/g, '""')}"`;
}

export const GET = api(async (req) => {
  const admin = await requireUser(["admin"]);
  const p = parseQuery(req, q);
  const rows = await exportBookings({ q: p.q, status: p.status });
  const head = ["شناسه", "کد رهگیری", "وضعیت", "فیلم", "زمان سانس", "مشتری", "موبایل", "خانم", "آقا", "تعداد", "مبلغ (تومان)", "زمان ثبت", "دلیل لغو"];
  const lines = [head.map(cell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.trackingCode,
        r.status,
        r.movieTitle,
        r.startsAt.toISOString(),
        r.customerName,
        r.customerPhone,
        r.womenCount,
        r.menCount,
        r.totalSeats,
        r.totalAmountToman,
        r.createdAt.toISOString(),
        r.cancelReason ?? "",
      ]
        .map(cell)
        .join(","),
    );
  }
  await audit(db, { actorId: admin.id, action: "EXPORT", entity: "booking", after: { count: rows.length, filter: p } });
  return new Response("\uFEFF" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="bookings.csv"',
    },
  });
});
