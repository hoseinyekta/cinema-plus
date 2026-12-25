import { NextResponse } from "next/server";
import { getOptionalUser } from "@/lib/auth";
import { api, intParam } from "@/lib/errors";
import { buildSeatMap } from "@/lib/services/seat-map";

export const dynamic = "force-dynamic";

export const GET = api<{ id: string }>(async (_req, { params }) => {
  const id = intParam(params.id);
  const u = await getOptionalUser();
  return NextResponse.json(await buildSeatMap(id, u?.id ?? null));
});
