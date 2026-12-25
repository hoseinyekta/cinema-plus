import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ApiError, api } from "@/lib/errors";

export const GET = api(async () => {
  const s = await requireUser();
  const [u] = await db.select().from(users).where(eq(users.id, s.id));
  if (!u) throw new ApiError(401, "UNAUTHORIZED", "کاربر یافت نشد");
  return NextResponse.json({ id: u.id, name: u.name, phone: u.phone, email: u.email, role: u.role });
});
