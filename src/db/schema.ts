import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", ["user", "staff", "admin"]);
export const releaseStatus = pgEnum("release_status", ["now", "upcoming"]);
export const seatType = pgEnum("seat_type", ["NORMAL", "WOMEN", "VIP", "DISABLED"]);
export const showtimeStatus = pgEnum("showtime_status", ["SCHEDULED", "CANCELLED"]);
export const seatStatus = pgEnum("seat_status", ["FREE", "HELD", "BOOKED", "DISABLED"]);
export const bookingStatus = pgEnum("booking_status", ["PENDING", "PAID", "CANCELLED", "EXPIRED"]);
export const genderEnum = pgEnum("gender", ["WOMAN", "MAN"]);
export const priceTimeRule = pgEnum("price_time_rule", ["ANY", "WEEKEND", "PEAK"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  phone: varchar("phone", { length: 20 }).notNull().unique(),
  email: varchar("email", { length: 200 }),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const refreshTokens = pgTable(
  "refresh_tokens",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 100 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    replacedBy: integer("replaced_by"),
  },
  (t) => [index("refresh_tokens_user_idx").on(t.userId)],
);

export const passwordResets = pgTable("password_resets", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: varchar("token_hash", { length: 100 }).notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export const movies = pgTable(
  "movies",
  {
    id: serial("id").primaryKey(),
    title: varchar("title", { length: 200 }).notNull(),
    synopsis: text("synopsis").notNull().default(""),
    durationMin: integer("duration_min").notNull(),
    ageRating: varchar("age_rating", { length: 20 }).notNull().default("همه سنین"),
    posterPath: text("poster_path"),
    releaseStatus: releaseStatus("release_status").notNull().default("now"),
    releaseDate: timestamp("release_date", { withTimezone: true }),
    genres: text("genres").array().notNull().default([]),
    cast: jsonb("cast").$type<{ name: string; role: string }[]>().notNull().default([]),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("movies_status_idx").on(t.releaseStatus)],
);

export const cinemas = pgTable("cinemas", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  city: varchar("city", { length: 100 }).notNull(),
  address: text("address").notNull().default(""),
});

export const halls = pgTable("halls", {
  id: serial("id").primaryKey(),
  cinemaId: integer("cinema_id").notNull().references(() => cinemas.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 100 }).notNull(),
  rowsCount: integer("rows_count").notNull(),
  colsCount: integer("cols_count").notNull(),
  screenWidth: doublePrecision("screen_width").notNull().default(12),
  screenHeight: doublePrecision("screen_height").notNull().default(5.5),
  screenBottomY: doublePrecision("screen_bottom_y").notNull().default(1),
  screenZ: doublePrecision("screen_z").notNull().default(0),
  seatWidth: doublePrecision("seat_width").notNull().default(0.55),
  seatPitchX: doublePrecision("seat_pitch_x").notNull().default(0.6),
  rowPitchZ: doublePrecision("row_pitch_z").notNull().default(1.1),
  firstRowZ: doublePrecision("first_row_z").notNull().default(6),
  floorSlope: doublePrecision("floor_slope").notNull().default(0.03),
  womenRowsCount: integer("women_rows_count").notNull().default(4),
});

export const hallAisles = pgTable("hall_aisles", {
  id: serial("id").primaryKey(),
  hallId: integer("hall_id").notNull().references(() => halls.id, { onDelete: "cascade" }),
  afterCol: integer("after_col").notNull(),
  width: doublePrecision("width").notNull(),
});

export const seats = pgTable(
  "seats",
  {
    id: serial("id").primaryKey(),
    hallId: integer("hall_id").notNull().references(() => halls.id, { onDelete: "cascade" }),
    rowIndex: integer("row_index").notNull(),
    rowLabel: varchar("row_label", { length: 4 }).notNull(),
    seatNumber: integer("seat_number").notNull(),
    colIndex: integer("col_index").notNull(),
    x: doublePrecision("x").notNull(),
    y: doublePrecision("y").notNull(),
    z: doublePrecision("z").notNull(),
    type: seatType("type").notNull().default("NORMAL"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [uniqueIndex("seats_hall_row_num_uq").on(t.hallId, t.rowIndex, t.seatNumber)],
);

export const showtimes = pgTable(
  "showtimes",
  {
    id: serial("id").primaryKey(),
    movieId: integer("movie_id").notNull().references(() => movies.id),
    hallId: integer("hall_id").notNull().references(() => halls.id, { onDelete: "cascade" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    status: showtimeStatus("status").notNull().default("SCHEDULED"),
  },
  (t) => [index("showtimes_hall_time_idx").on(t.hallId, t.startsAt), index("showtimes_movie_idx").on(t.movieId)],
);

export const showtimeSeats = pgTable(
  "showtime_seats",
  {
    id: serial("id").primaryKey(),
    showtimeId: integer("showtime_id").notNull().references(() => showtimes.id, { onDelete: "cascade" }),
    seatId: integer("seat_id").notNull().references(() => seats.id, { onDelete: "cascade" }),
    status: seatStatus("status").notNull().default("FREE"),
    holdUserId: integer("hold_user_id").references(() => users.id, { onDelete: "set null" }),
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    holdWomen: integer("hold_women"),
    holdMen: integer("hold_men"),
    bookingId: integer("booking_id"),
    version: integer("version").notNull().default(0),
  },
  (t) => [
    uniqueIndex("showtime_seats_uq").on(t.showtimeId, t.seatId),
    index("showtime_seats_hold_idx").on(t.status, t.holdExpiresAt),
    index("showtime_seats_booking_idx").on(t.bookingId),
  ],
);

export const prices = pgTable("prices", {
  id: serial("id").primaryKey(),
  hallId: integer("hall_id").notNull().references(() => halls.id, { onDelete: "cascade" }),
  seatType: seatType("seat_type").notNull(),
  rowFrom: integer("row_from"),
  rowTo: integer("row_to"),
  timeRule: priceTimeRule("time_rule").notNull().default("ANY"),
  amountToman: integer("amount_toman").notNull(),
  priority: integer("priority").notNull().default(0),
});

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id),
    showtimeId: integer("showtime_id").notNull().references(() => showtimes.id),
    trackingCode: varchar("tracking_code", { length: 10 }).notNull().unique(),
    womenCount: integer("women_count").notNull(),
    menCount: integer("men_count").notNull(),
    totalSeats: integer("total_seats").notNull(),
    totalAmountToman: integer("total_amount_toman").notNull(),
    status: bookingStatus("status").notNull().default("PENDING"),
    cancelReason: text("cancel_reason"),
    customerName: varchar("customer_name", { length: 120 }).notNull().default(""),
    customerPhone: varchar("customer_phone", { length: 20 }).notNull().default(""),
    customerEmail: varchar("customer_email", { length: 200 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("bookings_user_idx").on(t.userId), index("bookings_showtime_idx").on(t.showtimeId)],
);

export const bookingItems = pgTable(
  "booking_items",
  {
    id: serial("id").primaryKey(),
    bookingId: integer("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    seatId: integer("seat_id").notNull().references(() => seats.id),
    priceToman: integer("price_toman").notNull(),
    genderAssigned: genderEnum("gender_assigned").notNull(),
  },
  (t) => [index("booking_items_booking_idx").on(t.bookingId)],
);

export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  bookingId: integer("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  gateway: varchar("gateway", { length: 30 }).notNull(),
  authority: varchar("authority", { length: 100 }).notNull().unique(),
  refId: varchar("ref_id", { length: 100 }),
  amountToman: integer("amount_toman").notNull(),
  status: varchar("status", { length: 30 }).notNull().default("INIT"),
  rawPayload: jsonb("raw_payload"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tickets = pgTable("tickets", {
  id: serial("id").primaryKey(),
  bookingId: integer("booking_id").notNull().unique().references(() => bookings.id, { onDelete: "cascade" }),
  trackingCode: varchar("tracking_code", { length: 10 }).notNull().unique(),
  qrPayloadSigned: text("qr_payload_signed").notNull(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    actorId: integer("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: varchar("action", { length: 50 }).notNull(),
    entity: varchar("entity", { length: 50 }).notNull(),
    entityId: varchar("entity_id", { length: 50 }),
    before: jsonb("before"),
    after: jsonb("after"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt)],
);
