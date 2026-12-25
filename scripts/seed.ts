import "dotenv/config";
import { sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { seed } from "@/db/seed";

async function main() {
  if (process.argv.includes("--reset")) {
    await db.execute(
      sql`truncate table audit_logs, tickets, payments, booking_items, bookings, showtime_seats, showtimes, prices, seats, hall_aisles, halls, cinemas, movies, password_resets, refresh_tokens, users restart identity cascade`,
    );
  }
  await seed();
  console.log("seed done");
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
