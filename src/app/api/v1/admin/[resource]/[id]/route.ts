import { NextResponse } from "next/server";
import { deleteRow, getResource, getRow, updateRow } from "@/lib/admin-resources";
import { requireUser } from "@/lib/auth";
import { api, intParam, parseBody } from "@/lib/errors";

export const dynamic = "force-dynamic";

export const GET = api<{ resource: string; id: string }>(async (_req, { params }) => {
  await requireUser(["admin"]);
  return NextResponse.json(await getRow(getResource(params.resource), intParam(params.id)));
});

export const PATCH = api<{ resource: string; id: string }>(async (req, { params }) => {
  const admin = await requireUser(["admin"]);
  const r = getResource(params.resource);
  const body = await parseBody(req, r.update);
  return NextResponse.json(await updateRow(r, admin.id, intParam(params.id), body));
});

export const DELETE = api<{ resource: string; id: string }>(async (_req, { params }) => {
  const admin = await requireUser(["admin"]);
  return NextResponse.json(await deleteRow(getResource(params.resource), admin.id, intParam(params.id)));
});
