import { NextResponse } from "next/server";
import { and, eq, isNull, gt } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { passwordResets, refreshTokens, users } from "@/db/schema";
import { hashPassword, hashToken } from "@/lib/auth";
import { ApiError, api, parseBody, rateLimit } from "@/lib/errors";

const schema = z.object({
  token: z.string().min(10, "کد بازیابی نامعتبر است"),
  password: z.string().min(8, "رمز عبور باید حداقل ۸ نویسه باشد").max(100),
});

export const POST = api(async (req) => {
  rateLimit(req, "reset", 10, 60_000);
  const body = await parseBody(req, schema);
  const [row] = await db
    .select()
    .from(passwordResets)
    .where(
      and(
        eq(passwordResets.tokenHash, hashToken(body.token)),
        isNull(passwordResets.usedAt),
        gt(passwordResets.expiresAt, new Date()),
      ),
    );
  if (!row) throw new ApiError(400, "INVALID_TOKEN", "کد بازیابی نامعتبر یا منقضی شده است");
  const hash = await hashPassword(body.password);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ passwordHash: hash }).where(eq(users.id, row.userId));
    await tx.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.id, row.id));
    await tx
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.userId, row.userId), isNull(refreshTokens.revokedAt)));
  });
  return NextResponse.json({ ok: true });
});
