import crypto from "node:crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { refreshTokens, users } from "@/db/schema";
import { ApiError } from "@/lib/errors";

export type Role = "user" | "staff" | "admin";
export interface SessionUser {
  id: number;
  role: Role;
  name: string;
}

const ACCESS_SECONDS = 15 * 60;
const REFRESH_DAYS = 30;
export const ACCESS_COOKIE = "cp_access";
export const REFRESH_COOKIE = "cp_refresh";

function jwtKey() {
  const s =
    process.env.JWT_SECRET ??
    crypto.createHash("sha256").update(`cp-jwt:${process.env.DATABASE_URL ?? ""}`).digest("hex");
  return new TextEncoder().encode(s);
}

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scryptAsync(password, salt);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, saltHex, keyHex] = stored.split("$");
  if (alg !== "scrypt" || !saltHex || !keyHex) return false;
  const key = await scryptAsync(password, Buffer.from(saltHex, "hex"));
  const expected = Buffer.from(keyHex, "hex");
  return expected.length === key.length && crypto.timingSafeEqual(expected, key);
}

export async function signAccess(u: SessionUser): Promise<string> {
  return new SignJWT({ role: u.role, name: u.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(u.id))
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_SECONDS}s`)
    .sign(jwtKey());
}

export async function getOptionalUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, jwtKey(), { algorithms: ["HS256"] });
    return { id: Number(payload.sub), role: payload.role as Role, name: String(payload.name ?? "") };
  } catch {
    return null;
  }
}

export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const u = await getOptionalUser();
  if (!u) throw new ApiError(401, "UNAUTHORIZED", "برای ادامه وارد حساب کاربری شوید");
  if (roles && !roles.includes(u.role)) throw new ApiError(403, "FORBIDDEN", "شما به این بخش دسترسی ندارید");
  return u;
}

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

async function setCookies(access: string, refresh: string) {
  const jar = await cookies();
  const secure = process.env.COOKIE_SECURE === "true";
  jar.set(ACCESS_COOKIE, access, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: ACCESS_SECONDS });
  jar.set(REFRESH_COOKIE, refresh, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/api/v1/auth",
    maxAge: REFRESH_DAYS * 86400,
  });
}

export async function startSession(user: SessionUser): Promise<void> {
  const refresh = crypto.randomBytes(48).toString("base64url");
  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash: sha256(refresh),
    expiresAt: new Date(Date.now() + REFRESH_DAYS * 86400_000),
  });
  await setCookies(await signAccess(user), refresh);
}

/** چرخش Refresh Token؛ استفاده مجدد از توکن باطل‌شده کل نشست‌های کاربر را باطل می‌کند */
export async function rotateSession(): Promise<SessionUser> {
  const jar = await cookies();
  const raw = jar.get(REFRESH_COOKIE)?.value;
  if (!raw) throw new ApiError(401, "UNAUTHORIZED", "نشست شما منقضی شده است");
  const hash = sha256(raw);
  const [row] = await db.select().from(refreshTokens).where(eq(refreshTokens.tokenHash, hash));
  if (!row) throw new ApiError(401, "UNAUTHORIZED", "نشست نامعتبر است");
  if (row.revokedAt) {
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.userId, row.userId), isNull(refreshTokens.revokedAt)));
    throw new ApiError(401, "TOKEN_REUSE", "نشست نامعتبر است؛ دوباره وارد شوید");
  }
  if (row.expiresAt < new Date()) throw new ApiError(401, "UNAUTHORIZED", "نشست شما منقضی شده است");
  const [u] = await db.select().from(users).where(eq(users.id, row.userId));
  if (!u) throw new ApiError(401, "UNAUTHORIZED", "کاربر یافت نشد");
  const session: SessionUser = { id: u.id, role: u.role, name: u.name };
  const next = crypto.randomBytes(48).toString("base64url");
  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(refreshTokens)
      .values({
        userId: u.id,
        tokenHash: sha256(next),
        expiresAt: new Date(Date.now() + REFRESH_DAYS * 86400_000),
      })
      .returning({ id: refreshTokens.id });
    await tx
      .update(refreshTokens)
      .set({ revokedAt: new Date(), replacedBy: created.id })
      .where(eq(refreshTokens.id, row.id));
  });
  await setCookies(await signAccess(session), next);
  return session;
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const raw = jar.get(REFRESH_COOKIE)?.value;
  if (raw) {
    await db.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.tokenHash, sha256(raw)));
  }
  jar.delete(ACCESS_COOKIE);
  jar.set(REFRESH_COOKIE, "", { path: "/api/v1/auth", maxAge: 0 });
}

export const hashToken = sha256;
