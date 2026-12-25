/* eslint-disable @typescript-eslint/no-explicit-any */
import { and, desc, eq, ilike, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cinemas, halls, movies, prices } from "@/db/schema";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { toMovieDTO } from "@/lib/services/movies";

type AnyTable = any;

const movieBase = z.object({
  title: z.string().trim().min(1, "عنوان فیلم الزامی است").max(200),
  synopsis: z.string().max(5000).default(""),
  durationMin: z.number().int("مدت باید عدد صحیح باشد").min(1, "مدت فیلم نامعتبر است").max(400, "مدت فیلم نامعتبر است"),
  ageRating: z.string().trim().min(1).max(20).default("همه سنین"),
  posterPath: z.string().max(300).nullable().optional(),
  releaseStatus: z.enum(["now", "upcoming"]).default("now"),
  releaseDate: z.string().nullable().optional(),
  genres: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  cast: z
    .array(z.object({ name: z.string().trim().min(1).max(100), role: z.string().trim().max(100).default("بازیگر") }))
    .max(30)
    .default([]),
});

const cinemaBase = z.object({
  name: z.string().trim().min(2, "نام سینما الزامی است").max(200),
  city: z.string().trim().min(2, "نام شهر الزامی است").max(100),
  address: z.string().max(500).default(""),
});

const priceBase = z.object({
  hallId: z.number().int().positive(),
  seatType: z.enum(["NORMAL", "WOMEN", "VIP", "DISABLED"]),
  rowFrom: z.number().int().min(1).nullable().optional(),
  rowTo: z.number().int().min(1).nullable().optional(),
  timeRule: z.enum(["ANY", "WEEKEND", "PEAK"]).default("ANY"),
  amountToman: z.number().int("مبلغ باید عدد صحیح باشد").min(0, "مبلغ نمی‌تواند منفی باشد").max(100_000_000),
  priority: z.number().int().min(0).max(1000).default(0),
});

export interface Resource {
  entity: string;
  table: AnyTable;
  create: z.ZodType<any>;
  update: z.ZodType<any>;
  soft?: boolean;
  prepare?: (d: any) => any;
  list: (p: { page: number; size: number; q?: string; hallId?: number }) => Promise<{ items: any[]; total: number }>;
  serialize?: (row: any) => any;
}

const prepMovie = (d: any) => {
  const out = { ...d };
  if ("releaseDate" in out) out.releaseDate = out.releaseDate ? new Date(out.releaseDate) : null;
  return out;
};

export const RESOURCES: Record<string, Resource> = {
  movies: {
    entity: "movie",
    table: movies,
    create: movieBase,
    update: movieBase.partial(),
    soft: true,
    prepare: prepMovie,
    serialize: toMovieDTO,
    async list({ page, size, q }) {
      const where = and(isNull(movies.deletedAt), q ? ilike(movies.title, `%${q.replace(/[%_]/g, "\\$&")}%`) : undefined);
      const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(movies).where(where);
      const rows = await db
        .select()
        .from(movies)
        .where(where)
        .orderBy(desc(movies.id))
        .limit(size)
        .offset((page - 1) * size);
      return { items: rows.map(toMovieDTO), total: count };
    },
  },
  cinemas: {
    entity: "cinema",
    table: cinemas,
    create: cinemaBase,
    update: cinemaBase.partial(),
    async list({ page, size, q }) {
      const where = q ? ilike(cinemas.name, `%${q.replace(/[%_]/g, "\\$&")}%`) : undefined;
      const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(cinemas).where(where);
      const rows = await db
        .select()
        .from(cinemas)
        .where(where)
        .orderBy(desc(cinemas.id))
        .limit(size)
        .offset((page - 1) * size);
      return { items: rows, total: count };
    },
  },
  prices: {
    entity: "price",
    table: prices,
    create: priceBase.refine((v) => v.rowFrom == null || v.rowTo == null || v.rowFrom <= v.rowTo, {
      message: "ردیف شروع باید کوچک‌تر یا مساوی ردیف پایان باشد",
    }),
    update: priceBase.partial(),
    async list({ page, size, hallId }) {
      const where = hallId ? eq(prices.hallId, hallId) : undefined;
      const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(prices).where(where);
      const rows = await db
        .select({ p: prices, hallName: halls.name, cinemaName: cinemas.name })
        .from(prices)
        .innerJoin(halls, eq(prices.hallId, halls.id))
        .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id))
        .where(where)
        .orderBy(prices.hallId, desc(prices.priority), prices.id)
        .limit(size)
        .offset((page - 1) * size);
      return { items: rows.map((r) => ({ ...r.p, hallName: r.hallName, cinemaName: r.cinemaName })), total: count };
    },
  },
};

export function getResource(name: string): Resource {
  const r = RESOURCES[name];
  if (!r) throw new ApiError(404, "NOT_FOUND", "منبع یافت نشد");
  return r;
}

export async function createRow(r: Resource, actorId: number, data: any) {
  const values = r.prepare ? r.prepare(data) : data;
  return db.transaction(async (tx) => {
    const [row] = await (tx.insert(r.table).values(values).returning() as unknown as Promise<any[]>);
    await audit(tx, { actorId, action: "CREATE", entity: r.entity, entityId: row.id, after: row });
    return r.serialize ? r.serialize(row) : row;
  });
}

export async function updateRow(r: Resource, actorId: number, id: number, data: any) {
  const values = r.prepare ? r.prepare(data) : data;
  return db.transaction(async (tx) => {
    const [before] = await (tx.select().from(r.table).where(eq(r.table.id, id)).for("update") as unknown as Promise<any[]>);
    if (!before) throw new ApiError(404, "NOT_FOUND", "مورد یافت نشد");
    if (Object.keys(values).length === 0) throw new ApiError(422, "VALIDATION", "هیچ فیلدی برای ویرایش ارسال نشده است");
    const [after] = await (tx.update(r.table).set(values).where(eq(r.table.id, id)).returning() as unknown as Promise<any[]>);
    await audit(tx, { actorId, action: "UPDATE", entity: r.entity, entityId: id, before, after });
    return r.serialize ? r.serialize(after) : after;
  });
}

export async function deleteRow(r: Resource, actorId: number, id: number) {
  return db.transaction(async (tx) => {
    const [before] = await (tx.select().from(r.table).where(eq(r.table.id, id)).for("update") as unknown as Promise<any[]>);
    if (!before) throw new ApiError(404, "NOT_FOUND", "مورد یافت نشد");
    if (r.soft) await tx.update(r.table).set({ deletedAt: new Date() }).where(eq(r.table.id, id));
    else await tx.delete(r.table).where(eq(r.table.id, id));
    await audit(tx, { actorId, action: r.soft ? "SOFT_DELETE" : "DELETE", entity: r.entity, entityId: id, before });
    return { ok: true };
  });
}

export async function getRow(r: Resource, id: number) {
  const [row] = await (db.select().from(r.table).where(eq(r.table.id, id)) as unknown as Promise<any[]>);
  if (!row || (r.soft && row.deletedAt)) throw new ApiError(404, "NOT_FOUND", "مورد یافت نشد");
  return r.serialize ? r.serialize(row) : row;
}
