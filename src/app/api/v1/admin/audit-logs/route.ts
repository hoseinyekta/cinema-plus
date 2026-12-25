import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { api, parseQuery } from "@/lib/errors";

export const dynamic = "force-dynamic";

const q = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(30),
  entity: z.string().trim().max(50).optional(),
});

export const GET = api(async (req) => {
  await requireUser(["admin"]);
  const p = parseQuery(req, q);
  const where = p.entity ? eq(auditLogs.entity, p.entity) : undefined;
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(auditLogs).where(where);
  const rows = await db
    .select({ log: auditLogs, actorName: users.name })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.actorId, users.id))
    .where(where)
    .orderBy(desc(auditLogs.id))
    .limit(p.size)
    .offset((p.page - 1) * p.size);
  return NextResponse.json({
    items: rows.map((r) => ({ ...r.log, createdAt: r.log.createdAt.toISOString(), actorName: r.actorName })),
    page: p.page,
    size: p.size,
    total: count,
  });
});
