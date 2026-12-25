import crypto from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { ApiError, api } from "@/lib/errors";

export const dynamic = "force-dynamic";

const MAX = 2 * 1024 * 1024;

/** تشخیص MIME واقعی از Magic Bytes (نه از نام فایل یا هدر کلاینت) */
function sniff(b: Buffer): "jpg" | "png" | "webp" | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.length > 12 && b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return "webp";
  return null;
}

export const POST = api(async (req) => {
  const admin = await requireUser(["admin"]);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new ApiError(422, "VALIDATION", "فایل ارسال نشده است");
  if (file.size > MAX) throw new ApiError(413, "FILE_TOO_LARGE", "حجم فایل نباید بیشتر از ۲ مگابایت باشد");
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = sniff(buf);
  if (!ext) throw new ApiError(415, "BAD_FILE_TYPE", "فقط تصاویر JPG، PNG و WebP مجاز است");
  const name = `${crypto.randomBytes(16).toString("hex")}.${ext}`;
  const dir = path.join(process.cwd(), "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), buf);
  await audit(db, { actorId: admin.id, action: "UPLOAD", entity: "poster", entityId: name, after: { size: buf.length } });
  return NextResponse.json({ path: `/api/v1/uploads/${name}` }, { status: 201 });
});
