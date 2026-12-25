import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { hashPassword, startSession } from "@/lib/auth";
import { ApiError, api, parseBody, rateLimit } from "@/lib/errors";

const phoneSchema = z.string().regex(/^09\d{9}$/, "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد");

const schema = z.object({
  name: z.string().trim().min(2, "نام باید حداقل ۲ نویسه باشد").max(120),
  phone: phoneSchema,
  email: z.string().email("ایمیل نامعتبر است").optional().or(z.literal("")),
  password: z.string().min(8, "رمز عبور باید حداقل ۸ نویسه باشد").max(100),
});

export const POST = api(async (req) => {
  rateLimit(req, "register", 10, 60_000);
  const body = await parseBody(req, schema);
  const [dup] = await db.select({ id: users.id }).from(users).where(eq(users.phone, body.phone));
  if (dup) throw new ApiError(409, "PHONE_EXISTS", "این شماره موبایل قبلاً ثبت‌نام کرده است");
  const [u] = await db
    .insert(users)
    .values({
      name: body.name,
      phone: body.phone,
      email: body.email || null,
      passwordHash: await hashPassword(body.password),
      role: "user",
    })
    .returning();
  await startSession({ id: u.id, role: u.role, name: u.name });
  return NextResponse.json({ id: u.id, name: u.name, phone: u.phone, email: u.email, role: u.role }, { status: 201 });
});
