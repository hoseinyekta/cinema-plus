import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { api, intParam } from "@/lib/errors";
import { loadHallDTO, loadHallSeats } from "@/lib/services/halls";

export const dynamic = "force-dynamic";

export const GET = api<{ id: string }>(async (_req, { params }) => {
  await requireUser(["admin"]);
  const id = intParam(params.id);
  const [hall, seats] = await Promise.all([loadHallDTO(id), loadHallSeats(id)]);
  return NextResponse.json({ hall, seats });
});
