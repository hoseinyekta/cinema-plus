import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { startSession, verifyPassword } from "@/lib/auth";
import { ApiError, api, parseBody, rateLimit } from "@/lib/errors";

const schema = z.object({ phone: z.string().min(1, "شماره موبایل را وارد کنید"), password: z.string().min(1, "رمز عبور را وارد کنید") });

export const POST = api(async (req) => {
  rateLimit(req, "login", 15, 60_000);
  const body = await parseBody(req, schema);
  const [u] = await db.select().from(users).where(eq(users.phone, body.phone));
  const ok = u ? await verifyPassword(body.password, u.passwordHash) : false;
  if (!u || !ok) throw new ApiError(401, "INVALID_CREDENTIALS", "شماره موبایل یا رمز عبور اشتباه است");
  await startSession({ id: u.id, role: u.role, name: u.name });
  return NextResponse.json({ id: u.id, name: u.name, phone: u.phone, email: u.email, role: u.role });
});
