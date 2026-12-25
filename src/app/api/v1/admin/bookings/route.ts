import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { api, parseQuery } from "@/lib/errors";
import { searchBookings } from "@/lib/services/admin-bookings";

export const dynamic = "force-dynamic";

const q = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: z.enum(["PENDING", "PAID", "CANCELLED", "EXPIRED"]).optional(),
});

export const GET = api(async (req) => {
  await requireUser(["admin"]);
  const p = parseQuery(req, q);
  const { rows, total } = await searchBookings({ q: p.q, status: p.status }, p.page, p.size);
  return NextResponse.json({
    items: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), startsAt: r.startsAt.toISOString() })),
    page: p.page,
    size: p.size,
    total,
  });
});
