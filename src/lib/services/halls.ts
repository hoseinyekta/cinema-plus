import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { cinemas, hallAisles, halls, prices, seats, showtimes } from "@/db/schema";
import type { Tx } from "@/db/types";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { rowLabel, round3, seatPosition, type Aisle } from "@/lib/geometry";
import type { HallDTO, SeatDTO } from "@/lib/types";

export interface HallSpec {
  cinemaId: number;
  name: string;
  rows: number;
  cols: number;
  aisles: Aisle[];
  womenRowsCount: number;
  screenWidth: number;
  screenHeight: number;
  screenBottomY: number;
  screenZ: number;
  seatWidth: number;
  seatPitchX: number;
  rowPitchZ: number;
  firstRowZ: number;
  floorSlope: number;
}

export function seatTypeFor(row: number, rows: number, womenRows: number): "NORMAL" | "WOMEN" {
  return womenRows > 0 && row > rows - womenRows ? "WOMEN" : "NORMAL";
}

export function buildSeatRows(hallId: number, spec: HallSpec) {
  const out: (typeof seats.$inferInsert)[] = [];
  for (let r = 1; r <= spec.rows; r++) {
    for (let c = 1; c <= spec.cols; c++) {
      const p = seatPosition(spec, spec.aisles, spec.cols, r, c);
      out.push({
        hallId,
        rowIndex: r,
        rowLabel: rowLabel(r),
        seatNumber: c,
        colIndex: c,
        x: round3(p.x),
        y: round3(p.y),
        z: round3(p.z),
        type: seatTypeFor(r, spec.rows, spec.womenRowsCount),
        isActive: true,
      });
    }
  }
  return out;
}

/** ایجاد سالن + راهروها + صندلی‌ها + قیمت‌های پیش‌فرض در یک تراکنش */
export async function createHall(tx: Tx, spec: HallSpec, defaultPrice = 150_000) {
  const [hall] = await tx
    .insert(halls)
    .values({
      cinemaId: spec.cinemaId,
      name: spec.name,
      rowsCount: spec.rows,
      colsCount: spec.cols,
      screenWidth: spec.screenWidth,
      screenHeight: spec.screenHeight,
      screenBottomY: spec.screenBottomY,
      screenZ: spec.screenZ,
      seatWidth: spec.seatWidth,
      seatPitchX: spec.seatPitchX,
      rowPitchZ: spec.rowPitchZ,
      firstRowZ: spec.firstRowZ,
      floorSlope: spec.floorSlope,
      womenRowsCount: spec.womenRowsCount,
    })
    .returning();
  if (spec.aisles.length) {
    await tx.insert(hallAisles).values(spec.aisles.map((a) => ({ hallId: hall.id, afterCol: a.afterCol, width: a.width })));
  }
  const rows = buildSeatRows(hall.id, spec);
  for (let i = 0; i < rows.length; i += 500) await tx.insert(seats).values(rows.slice(i, i + 500));
  await tx.insert(prices).values([
    { hallId: hall.id, seatType: "NORMAL", timeRule: "ANY", amountToman: defaultPrice, priority: 0 },
    { hallId: hall.id, seatType: "WOMEN", timeRule: "ANY", amountToman: defaultPrice, priority: 0 },
    { hallId: hall.id, seatType: "VIP", timeRule: "ANY", amountToman: Math.round(defaultPrice * 1.5), priority: 0 },
  ]);
  return hall;
}

export async function loadHallDTO(hallId: number): Promise<HallDTO> {
  const [row] = await db
    .select({ h: halls, c: cinemas })
    .from(halls)
    .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id))
    .where(eq(halls.id, hallId));
  if (!row) throw new ApiError(404, "NOT_FOUND", "سالن یافت نشد");
  const aisles = await db.select().from(hallAisles).where(eq(hallAisles.hallId, hallId));
  const h = row.h;
  return {
    id: h.id,
    name: h.name,
    cinemaName: row.c.name,
    rows: h.rowsCount,
    cols: h.colsCount,
    screenWidth: h.screenWidth,
    screenHeight: h.screenHeight,
    screenBottomY: h.screenBottomY,
    screenZ: h.screenZ,
    seatWidth: h.seatWidth,
    seatPitchX: h.seatPitchX,
    rowPitchZ: h.rowPitchZ,
    firstRowZ: h.firstRowZ,
    floorSlope: h.floorSlope,
    womenRowsCount: h.womenRowsCount,
    aisles: aisles.map((a) => ({ afterCol: a.afterCol, width: a.width })),
  };
}

export async function loadHallSeats(hallId: number): Promise<SeatDTO[]> {
  const rows = await db.select().from(seats).where(eq(seats.hallId, hallId)).orderBy(seats.rowIndex, seats.seatNumber);
  return rows.map((s) => ({
    id: s.id,
    row: s.rowIndex,
    col: s.colIndex,
    number: s.seatNumber,
    rowLabel: s.rowLabel,
    label: `${s.rowLabel}${s.seatNumber}`,
    x: s.x,
    y: s.y,
    z: s.z,
    type: s.type,
    status: !s.isActive || s.type === "DISABLED" ? "DISABLED" : "FREE",
    price: 0,
    active: s.isActive,
  }));
}

export async function countActiveShowtimes(hallId: number): Promise<number> {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(showtimes)
    .where(and(eq(showtimes.hallId, hallId), eq(showtimes.status, "SCHEDULED"), gt(showtimes.startsAt, new Date())));
  return count;
}

/** تغییر تعداد ردیف‌های خانم‌ها؛ صندلی‌های غیرفعال تغییر نمی‌کنند و رزروهای قبلی (BOOKED) دست‌نخورده می‌مانند */
export async function applyWomenRows(tx: Tx, hallId: number, rows: number, womenRows: number, actorId: number) {
  await tx
    .update(seats)
    .set({ type: "WOMEN" })
    .where(and(eq(seats.hallId, hallId), gt(seats.rowIndex, rows - womenRows), sql`${seats.type} in ('NORMAL','VIP','WOMEN')`));
  await tx
    .update(seats)
    .set({ type: "NORMAL" })
    .where(and(eq(seats.hallId, hallId), sql`${seats.rowIndex} <= ${rows - womenRows}`, eq(seats.type, "WOMEN")));
  await audit(tx, { actorId, action: "UPDATE", entity: "hall_women_rows", entityId: hallId, after: { womenRows } });
}
