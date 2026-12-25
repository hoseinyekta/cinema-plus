import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { passwordResets, users } from "@/db/schema";
import { hashToken } from "@/lib/auth";
import { api, parseBody, rateLimit } from "@/lib/errors";

const schema = z.object({ phone: z.string().regex(/^09\d{9}$/, "شماره موبایل نامعتبر است") });

export const POST = api(async (req) => {
  rateLimit(req, "forgot", 5, 60_000);
  const { phone } = await parseBody(req, schema);
  const [u] = await db.select().from(users).where(eq(users.phone, phone));
  let devToken: string | undefined;
  if (u) {
    const token = crypto.randomBytes(24).toString("base64url");
    await db
      .insert(passwordResets)
      .values({ userId: u.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 30 * 60_000) });
    // پیامک واقعی در این نسخه وجود ندارد؛ توکن فقط در حالت توسعه برگردانده می‌شود
    console.log(`[auth] password reset token for ${phone}: ${token}`);
    if (process.env.EXPOSE_RESET_TOKEN === "true") devToken = token;
  }
  return NextResponse.json({ ok: true, message: "اگر این شماره ثبت شده باشد، کد بازیابی ارسال می‌شود.", devToken });
});
