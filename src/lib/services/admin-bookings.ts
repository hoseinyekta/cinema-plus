import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { bookings, movies, showtimes, users } from "@/db/schema";

export interface AdminBookingFilter {
  q?: string;
  status?: "PENDING" | "PAID" | "CANCELLED" | "EXPIRED";
}

function whereOf(f: AdminBookingFilter): SQL | undefined {
  const conds: (SQL | undefined)[] = [];
  if (f.status) conds.push(eq(bookings.status, f.status));
  if (f.q) {
    const like = `%${f.q.replace(/[%_]/g, "\\$&")}%`;
    conds.push(
      or(ilike(bookings.trackingCode, like), ilike(bookings.customerPhone, like), ilike(bookings.customerName, like)),
    );
  }
  return and(...conds);
}

const columns = {
  id: bookings.id,
  trackingCode: bookings.trackingCode,
  status: bookings.status,
  customerName: bookings.customerName,
  customerPhone: bookings.customerPhone,
  womenCount: bookings.womenCount,
  menCount: bookings.menCount,
  totalSeats: bookings.totalSeats,
  totalAmountToman: bookings.totalAmountToman,
  cancelReason: bookings.cancelReason,
  createdAt: bookings.createdAt,
  movieTitle: movies.title,
  startsAt: showtimes.startsAt,
  userName: users.name,
};

export async function searchBookings(f: AdminBookingFilter, page: number, size: number) {
  const where = whereOf(f);
  const base = db
    .select(columns)
    .from(bookings)
    .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
    .innerJoin(movies, eq(showtimes.movieId, movies.id))
    .innerJoin(users, eq(bookings.userId, users.id))
    .where(where)
    .orderBy(desc(bookings.id));
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(bookings).where(where);
  const rows = await base.limit(size).offset((page - 1) * size);
  return { rows, total: count };
}

export async function exportBookings(f: AdminBookingFilter) {
  const rows = await db
    .select(columns)
    .from(bookings)
    .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
    .innerJoin(movies, eq(showtimes.movieId, movies.id))
    .innerJoin(users, eq(bookings.userId, users.id))
    .where(whereOf(f))
    .orderBy(desc(bookings.id))
    .limit(10_000);
  return rows;
}
