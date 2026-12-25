"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useMe } from "@/features/auth/useMe";

const NAV = [
  ["/admin", "داشبورد و گزارش"],
  ["/admin/movies", "فیلم‌ها"],
  ["/admin/cinemas", "سینماها و سالن‌ها"],
  ["/admin/showtimes", "سانس‌ها"],
  ["/admin/prices", "قیمت‌ها"],
  ["/admin/bookings", "رزروها"],
  ["/admin/audit", "لاگ تغییرات"],
] as const;

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { data: me, isLoading } = useMe();
  const path = usePathname();
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (!me || me.role !== "admin") {
    return (
      <Card className="mx-auto max-w-md text-center">
        <p className="mb-3">دسترسی به پنل مدیریت فقط برای نقش «مدیر» مجاز است.</p>
        <Link href="/auth?next=/admin" className="rounded-xl bg-amber-400 px-4 py-2 font-bold text-black">
          ورود با حساب مدیر
        </Link>
      </Card>
    );
  }
  return (
    <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
      <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label="منوی مدیریت">
        {NAV.map(([href, label]) => {
          const active = href === "/admin" ? path === href : path.startsWith(href);
          return (
            <Link key={href} href={href} className={`shrink-0 rounded-xl px-4 py-2.5 text-sm ${active ? "bg-amber-400 font-bold text-black" : "bg-white/5 text-neutral-300 hover:bg-white/10"}`}>
              {label}
            </Link>
          );
        })}
      </nav>
      <section className="min-w-0">{children}</section>
    </div>
  );
}
