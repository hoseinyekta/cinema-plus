import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  cinemas,
  hallAisles,
  halls,
  movies,
  prices,
  seats,
  showtimeSeats,
  showtimes,
} from "@/db/schema";
import type { AllocSeat } from "@/lib/allocation";
import { resolvePrice, type PriceRule } from "@/lib/pricing";
import { ApiError } from "@/lib/errors";
import type { SeatDTO, SeatMapDTO, SeatStatus } from "@/lib/types";

export function isSeatFree(ss: { status: string; holdExpiresAt: Date | null }, now = new Date()): boolean {
  if (ss.status === "FREE") return true;
  return ss.status === "HELD" && !!ss.holdExpiresAt && ss.holdExpiresAt <= now;
}

async function loadRows(showtimeId: number) {
  return db
    .select({ ss: showtimeSeats, seat: seats })
    .from(showtimeSeats)
    .innerJoin(seats, eq(showtimeSeats.seatId, seats.id))
    .where(eq(showtimeSeats.showtimeId, showtimeId))
    .orderBy(seats.rowIndex, seats.seatNumber);
}

export async function loadAllocSeats(showtimeId: number): Promise<AllocSeat[]> {
  const [st] = await db.select().from(showtimes).where(eq(showtimes.id, showtimeId));
  if (!st || st.status !== "SCHEDULED") throw new ApiError(404, "NOT_FOUND", "سانس یافت نشد");
  const rows = await loadRows(showtimeId);
  const now = new Date();
  return rows.map(({ ss, seat }) => ({
    id: seat.id,
    rowIndex: seat.rowIndex,
    colIndex: seat.colIndex,
    seatNumber: seat.seatNumber,
    type: seat.type,
    isActive: seat.isActive,
    free: isSeatFree(ss, now) && ss.status !== "DISABLED",
  }));
}

export async function loadPriceRules(hallId: number): Promise<PriceRule[]> {
  return db.select().from(prices).where(eq(prices.hallId, hallId));
}

export async function buildSeatMap(showtimeId: number, userId: number | null): Promise<SeatMapDTO> {
  const [head] = await db
    .select({ st: showtimes, movie: movies, hall: halls, cinema: cinemas })
    .from(showtimes)
    .innerJoin(movies, eq(showtimes.movieId, movies.id))
    .innerJoin(halls, eq(showtimes.hallId, halls.id))
    .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id))
    .where(eq(showtimes.id, showtimeId));
  if (!head || head.st.status !== "SCHEDULED") throw new ApiError(404, "NOT_FOUND", "سانس یافت نشد");

  const [aisles, rows, rules] = await Promise.all([
    db.select().from(hallAisles).where(eq(hallAisles.hallId, head.hall.id)),
    loadRows(showtimeId),
    loadPriceRules(head.hall.id),
  ]);

  const now = new Date();
  const mine: { seatId: number; expiresAt: Date; women: number; men: number }[] = [];
  const dto: SeatDTO[] = rows.map(({ ss, seat }) => {
    let status: SeatStatus;
    if (!seat.isActive || seat.type === "DISABLED" || ss.status === "DISABLED") status = "DISABLED";
    else if (ss.status === "BOOKED") status = "BOOKED";
    else if (!isSeatFree(ss, now)) {
      if (userId != null && ss.holdUserId === userId) {
        status = "MINE";
        mine.push({
          seatId: seat.id,
          expiresAt: ss.holdExpiresAt as Date,
          women: ss.holdWomen ?? 0,
          men: ss.holdMen ?? 0,
        });
      } else status = "HELD";
    } else status = "FREE";
    let price = 0;
    if (seat.type !== "DISABLED") {
      try {
        price = resolvePrice(rules, seat, head.st.startsAt);
      } catch {
        price = 0;
      }
    }
    return {
      id: seat.id,
      row: seat.rowIndex,
      col: seat.colIndex,
      number: seat.seatNumber,
      rowLabel: seat.rowLabel,
      label: `${seat.rowLabel}${seat.seatNumber}`,
      x: seat.x,
      y: seat.y,
      z: seat.z,
      type: seat.type,
      status,
      price,
      active: seat.isActive,
    };
  });

  const h = head.hall;
  return {
    showtime: {
      id: head.st.id,
      startsAt: head.st.startsAt.toISOString(),
      endsAt: head.st.endsAt.toISOString(),
      movieId: head.movie.id,
      movieTitle: head.movie.title,
    },
    hall: {
      id: h.id,
      name: h.name,
      cinemaName: head.cinema.name,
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
    },
    seats: dto,
    myHold: mine.length
      ? {
          seatIds: mine.map((m) => m.seatId),
          expiresAt: new Date(Math.min(...mine.map((m) => m.expiresAt.getTime()))).toISOString(),
          women: mine[0].women,
          men: mine[0].men,
        }
      : null,
    serverTime: now.toISOString(),
  };
}
