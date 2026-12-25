import { NextResponse } from "next/server";
import { z } from "zod";
import { allocateGroup, type FillStrategy } from "@/lib/allocation";
import { api, intParam, parseBody, rateLimit } from "@/lib/errors";
import { rowLabel } from "@/lib/geometry";
import { loadAllocSeats } from "@/lib/services/seat-map";

export const dynamic = "force-dynamic";

const schema = z.object({
  anchorSeatId: z.number().int().positive(),
  women: z.number().int("تعداد خانم‌ها باید عدد صحیح باشد").min(0, "تعداد خانم‌ها نمی‌تواند منفی باشد"),
  men: z.number().int("تعداد آقایان باید عدد صحیح باشد").min(0, "تعداد آقایان نمی‌تواند منفی باشد"),
});

/** پیشنهاد جای‌دهی بدون قفل */
export const POST = api<{ id: string }>(async (req, { params }) => {
  rateLimit(req, "allocate", 120, 60_000);
  const showtimeId = intParam(params.id);
  const body = await parseBody(req, schema);
  const seats = await loadAllocSeats(showtimeId);
  const strategy: FillStrategy = process.env.FILL_STRATEGY === "column_asc" ? "column_asc" : "anchor_distance";
  const result = allocateGroup(seats, body.anchorSeatId, body.women, body.men, strategy);
  const byId = new Map(seats.map((s) => [s.id, s]));
  return NextResponse.json({
    anchorSeatId: body.anchorSeatId,
    women: result.women,
    men: result.men,
    seats: result.seats.map((s) => {
      const seat = byId.get(s.seatId)!;
      return {
        seatId: s.seatId,
        gender: s.gender,
        row: seat.rowIndex,
        col: seat.colIndex,
        label: `${rowLabel(seat.rowIndex)}${seat.seatNumber}`,
      };
    }),
    rowSummary: result.rowSummary.map((r) => ({ ...r, rowLabel: rowLabel(r.rowIndex) })),
    warnings: result.warnings,
  });
});
