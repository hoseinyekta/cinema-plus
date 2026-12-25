import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { api, parseQuery } from "@/lib/errors";
import { listUserBookings } from "@/lib/services/bookings";

const q = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(50).default(10),
});

export const GET = api(async (req) => {
  const u = await requireUser();
  const { page, size } = parseQuery(req, q);
  return NextResponse.json(await listUserBookings(u.id, page, size));
});
