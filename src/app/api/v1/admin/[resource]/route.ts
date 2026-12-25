import { NextResponse } from "next/server";
import { z } from "zod";
import { createRow, getResource } from "@/lib/admin-resources";
import { requireUser } from "@/lib/auth";
import { api, parseBody, parseQuery } from "@/lib/errors";

export const dynamic = "force-dynamic";

const q = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  hallId: z.coerce.number().int().positive().optional(),
});

export const GET = api<{ resource: string }>(async (req, { params }) => {
  await requireUser(["admin"]);
  const r = getResource(params.resource);
  const p = parseQuery(req, q);
  const { items, total } = await r.list(p);
  return NextResponse.json({ items, page: p.page, size: p.size, total });
});

export const POST = api<{ resource: string }>(async (req, { params }) => {
  const admin = await requireUser(["admin"]);
  const r = getResource(params.resource);
  const body = await parseBody(req, r.create);
  return NextResponse.json(await createRow(r, admin.id, body), { status: 201 });
});
