"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useMe } from "@/features/auth/useMe";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";

export default function Header() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const router = useRouter();

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    qc.setQueryData(["me"], null);
    qc.invalidateQueries();
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-neutral-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-xl font-black tracking-tight">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-rose-500 text-neutral-950">▶</span>
          <span>
            سینما<span className="text-amber-400">پلاس</span>
          </span>
        </Link>
        <nav className="flex flex-wrap items-center gap-1 text-sm" aria-label="ناوبری اصلی">
          <Link href="/" className="rounded-lg px-3 py-2 hover:bg-white/10">
            فیلم‌ها
          </Link>
          {me && (
            <Link href="/my-bookings" className="rounded-lg px-3 py-2 hover:bg-white/10">
              بلیت‌های من
            </Link>
          )}
          {me && (me.role === "staff" || me.role === "admin") && (
            <Link href="/staff/verify" className="rounded-lg px-3 py-2 hover:bg-white/10">
              بررسی بلیت
            </Link>
          )}
          {me?.role === "admin" && (
            <Link href="/admin" className="rounded-lg px-3 py-2 text-amber-300 hover:bg-white/10">
              مدیریت
            </Link>
          )}
          {me ? (
            <span className="flex items-center gap-2">
              <span className="hidden text-neutral-400 sm:inline">{me.name}</span>
              <Button variant="secondary" onClick={logout} className="!py-1.5">
                خروج
              </Button>
            </span>
          ) : (
            <Link href="/auth" className="rounded-xl bg-amber-400 px-4 py-2 font-bold text-neutral-950 hover:bg-amber-300">
              ورود / ثبت‌نام
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
