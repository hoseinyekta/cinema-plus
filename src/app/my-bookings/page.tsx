"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { api, ApiClientError } from "@/lib/api-client";
import { faNum, formatJalaliDay, formatTime, formatToman, STATUS_FA } from "@/lib/format";
import type { BookingDTO, Paged } from "@/lib/types";

const badge: Record<string, string> = {
  PAID: "bg-emerald-900 text-emerald-200",
  PENDING: "bg-amber-900 text-amber-200",
  CANCELLED: "bg-rose-900 text-rose-200",
  EXPIRED: "bg-neutral-800 text-neutral-300",
};

export default function MyBookingsPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useQuery({
    queryKey: ["my-bookings", page],
    queryFn: () => api<Paged<BookingDTO>>("/me/bookings", { query: { page, size: 8 } }),
    retry: false,
  });
  if (error instanceof ApiClientError && error.status === 401) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <p className="mb-3">برای مشاهده بلیت‌ها وارد شوید.</p>
        <Link href="/auth?next=/my-bookings" className="rounded-xl bg-amber-400 px-4 py-2 font-bold text-black">
          ورود
        </Link>
      </Card>
    );
  }
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-4 text-2xl font-black">بلیت‌های من</h1>
      {isLoading && <Skeleton className="h-40 w-full" />}
      {data && data.items.length === 0 && <p className="rounded-xl border border-dashed border-neutral-700 p-8 text-center text-neutral-400">هنوز رزروی ندارید.</p>}
      <div className="space-y-3">
        {data?.items.map((b) => (
          <Card key={b.id} className="flex flex-wrap items-center justify-between gap-3" data-testid="booking-row">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold">{b.showtime.movieTitle}</h2>
                <span className={`rounded-md px-2 py-0.5 text-xs ${badge[b.status]}`}>{STATUS_FA[b.status]}</span>
              </div>
              <p className="mt-1 text-sm text-neutral-400">
                {b.showtime.cinemaName} - {b.showtime.hallName} | {formatJalaliDay(b.showtime.startsAt)} ساعت {formatTime(b.showtime.startsAt)}
              </p>
              <p className="mt-1 text-xs text-neutral-300">
                صندلی‌ها: {b.items.map((i) => i.label).join("، ")} · {formatToman(b.totalAmountToman)} · کد: <span className="font-mono" dir="ltr">{b.trackingCode}</span>
              </p>
              {b.cancelReason && <p className="mt-1 text-xs text-rose-300">دلیل: {b.cancelReason}</p>}
            </div>
            {b.status === "PAID" && (
              <Link href={`/ticket/${b.trackingCode}`} className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-black">
                مشاهده بلیت
              </Link>
            )}
            {b.status === "PENDING" && (
              <Link href={`/booking/${b.showtime.id}`} className="rounded-xl bg-neutral-800 px-4 py-2 text-sm">
                ادامه رزرو
              </Link>
            )}
          </Card>
        ))}
      </div>
      {pages > 1 && (
        <div className="mt-5 flex items-center justify-center gap-3">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            قبلی
          </Button>
          <span className="text-sm">
            {faNum(page)} / {faNum(pages)}
          </span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            بعدی
          </Button>
        </div>
      )}
    </div>
  );
}
