import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { api, parseBody, rateLimit } from "@/lib/errors";
import { createBooking } from "@/lib/services/bookings";

export const dynamic = "force-dynamic";

const schema = z.object({
  showtimeId: z.number().int().positive(),
  customer: z.object({
    name: z.string().trim().min(2, "نام باید حداقل ۲ نویسه باشد").max(120),
    phone: z.string().regex(/^09\d{9}$/, "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد"),
    email: z.string().email("ایمیل نامعتبر است").optional().or(z.literal("")),
  }),
});

export const POST = api(async (req) => {
  const u = await requireUser();
  rateLimit(req, "bookings", 30, 60_000);
  const body = await parseBody(req, schema);
  const r = await createBooking(u.id, body.showtimeId, {
    name: body.customer.name,
    phone: body.customer.phone,
    email: body.customer.email || null,
  });
  return NextResponse.json(r, { status: 201 });
});
