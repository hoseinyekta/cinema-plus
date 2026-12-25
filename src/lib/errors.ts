import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { AllocationError } from "@/lib/allocation";

z.config(z.locales.fa());

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export function errorBody(code: string, message: string, details?: unknown) {
  return { error: { code, message, details: details ?? {} } };
}

type PgLike = { code?: string; cause?: PgLike };
function pgCode(e: unknown): string | undefined {
  let cur = e as PgLike | undefined;
  for (let i = 0; i < 4 && cur; i++) {
    if (cur.code && /^[0-9A-Z]{5}$/.test(cur.code)) return cur.code;
    cur = cur.cause;
  }
  return undefined;
}

export function errorResponse(e: unknown): NextResponse {
  if (e instanceof ApiError) {
    return NextResponse.json(errorBody(e.code, e.message, e.details), { status: e.status });
  }
  if (e instanceof AllocationError) {
    const status = e.code === "CAPACITY_INSUFFICIENT" ? 409 : e.code === "VALIDATION" ? 422 : 409;
    return NextResponse.json(errorBody(e.code, e.message, e.details), { status });
  }
  if (e instanceof ZodError) {
    return NextResponse.json(
      errorBody("VALIDATION", e.issues[0]?.message ?? "داده‌های ورودی نامعتبر است", { issues: e.issues }),
      { status: 422 },
    );
  }
  const code = pgCode(e);
  if (code === "23505") {
    return NextResponse.json(errorBody("CONFLICT", "این مقدار قبلاً ثبت شده است"), { status: 409 });
  }
  if (code === "40P01" || code === "40001") {
    return NextResponse.json(errorBody("SEAT_CONFLICT", "همزمان با درخواست دیگری تداخل رخ داد؛ دوباره تلاش کنید"), {
      status: 409,
    });
  }
  if (code === "23503") {
    return NextResponse.json(errorBody("REFERENCE_ERROR", "این مورد به داده‌های دیگر وابسته است"), { status: 409 });
  }
  console.error("[api] unhandled error", e);
  return NextResponse.json(errorBody("INTERNAL", "خطای داخلی سرور"), { status: 500 });
}

type Ctx<P> = { params: P };

export function api<P extends Record<string, string> = Record<string, never>>(
  fn: (req: NextRequest, ctx: Ctx<P>) => Promise<Response>,
) {
  return async (req: NextRequest, ctx: { params: Promise<P> }): Promise<Response> => {
    try {
      const params = await ctx.params;
      return await fn(req, { params });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export async function parseBody<S extends z.ZodType>(req: Request, schema: S): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "BAD_JSON", "بدنه درخواست باید JSON معتبر باشد");
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    throw new ApiError(422, "VALIDATION", r.error.issues[0]?.message ?? "داده‌های ورودی نامعتبر است", {
      issues: r.error.issues,
    });
  }
  return r.data;
}

export function parseQuery<S extends z.ZodType>(req: Request, schema: S): z.output<S> {
  const obj: Record<string, string> = {};
  new URL(req.url).searchParams.forEach((v, k) => {
    obj[k] = v;
  });
  const r = schema.safeParse(obj);
  if (!r.success) {
    throw new ApiError(422, "VALIDATION", r.error.issues[0]?.message ?? "پارامتر نامعتبر است", {
      issues: r.error.issues,
    });
  }
  return r.data;
}

export function intParam(v: string, name = "شناسه"): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, "BAD_ID", `${name} نامعتبر است`);
  return n;
}

const buckets = new Map<string, { count: number; reset: number }>();

export function rateLimit(req: Request, key: string, limit: number, windowMs: number) {
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const k = `${key}:${ip}`;
  const now = Date.now();
  const b = buckets.get(k);
  if (!b || b.reset < now) {
    buckets.set(k, { count: 1, reset: now + windowMs });
    if (buckets.size > 5000) {
      for (const [bk, bv] of buckets) if (bv.reset < now) buckets.delete(bk);
    }
    return;
  }
  b.count++;
  if (b.count > limit) {
    throw new ApiError(429, "RATE_LIMITED", "تعداد درخواست‌ها بیش از حد مجاز است؛ کمی بعد دوباره تلاش کنید", {
      retryAfterSec: Math.ceil((b.reset - now) / 1000),
    });
  }
}

export function appOrigin(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? "http";
  if (host) return `${proto}://${host}`;
  return new URL(req.url).origin;
}
