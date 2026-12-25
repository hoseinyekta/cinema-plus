import { NextResponse } from "next/server";
import { api } from "@/lib/errors";
import { endSession } from "@/lib/auth";

export const POST = api(async () => {
  await endSession();
  return NextResponse.json({ ok: true });
});
