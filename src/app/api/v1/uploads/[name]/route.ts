import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { ApiError, api } from "@/lib/errors";

export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export const GET = api<{ name: string }>(async (_req, { params }) => {
  const m = /^([a-f0-9]{32})\.(jpg|png|webp)$/.exec(params.name);
  if (!m) throw new ApiError(404, "NOT_FOUND", "فایل یافت نشد");
  try {
    const buf = await readFile(path.join(process.cwd(), "uploads", params.name));
    return new NextResponse(new Uint8Array(buf), {
      headers: { "Content-Type": TYPES[m[2]], "Cache-Control": "public, max-age=31536000, immutable" },
    });
  } catch {
    throw new ApiError(404, "NOT_FOUND", "فایل یافت نشد");
  }
});
