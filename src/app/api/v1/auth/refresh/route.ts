import { NextResponse } from "next/server";
import { api, rateLimit } from "@/lib/errors";
import { rotateSession } from "@/lib/auth";

export const POST = api(async (req) => {
  rateLimit(req, "refresh", 60, 60_000);
  const u = await rotateSession();
  return NextResponse.json({ id: u.id, name: u.name, role: u.role });
});
