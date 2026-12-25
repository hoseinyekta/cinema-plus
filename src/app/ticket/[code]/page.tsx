"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Stepper } from "@/components/ui/Stepper";
import { api, ApiClientError } from "@/lib/api-client";
import { faNum, formatJalaliDay, formatJalaliDateTime, formatTime, formatToman } from "@/lib/format";
import type { BookingDTO } from "@/lib/types";

interface TicketRes {
  ticket: { trackingCode: string; qrPayload: string; qrDataUrl: string; issuedAt: string; usedAt: string | null };
  booking: BookingDTO;
}

export default function TicketPage() {
  const { code } = useParams<{ code: string }>();
  const { data, isLoading, error } = useQuery({ queryKey: ["ticket", code], queryFn: () => api<TicketRes>(`/tickets/${code}`), retry: false });

  if (isLoading) return <Skeleton className="mx-auto h-96 max-w-xl" />;
  if (error || !data) {
    const unauth = error instanceof ApiClientError && error.status === 401;
    return (
      <Card className="mx-auto max-w-md text-center">
        <p className="mb-3">{unauth ? "برای مشاهده بلیت ابتدا وارد شوید." : "بلیت یافت نشد."}</p>
        <Link href={unauth ? `/auth?next=${encodeURIComponent(`/ticket/${code}`)}` : "/"} className="rounded-xl bg-amber-400 px-4 py-2 font-bold text-black">
          {unauth ? "ورود" : "بازگشت"}
        </Link>
      </Card>
    );
  }
  const { ticket, booking: b } = data;

  return (
    <div className="mx-auto max-w-xl">
      <Stepper steps={["انتخاب فیلم و سانس", "انتخاب صندلی", "پرداخت", "دریافت بلیت"]} current={3} />
      <div className="mb-3 rounded-xl bg-emerald-950 p-3 text-center text-sm text-emerald-200" data-testid="ticket-success">
        ✅ پرداخت با موفقیت انجام شد. بلیت شما صادر شد.
      </div>
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-neutral-900 shadow-2xl">
        <div className="bg-gradient-to-l from-amber-400 to-rose-500 p-5 text-neutral-950">
          <div className="text-xs font-bold opacity-80">سینماپلاس</div>
          <h1 className="text-2xl font-black">{b.showtime.movieTitle}</h1>
        </div>
        <div className="grid gap-5 p-5 sm:grid-cols-3">
          <div className="space-y-2 text-sm sm:col-span-2">
            <Row k="سینما" v={`${b.showtime.cinemaName} - ${b.showtime.hallName}`} />
            <Row k="تاریخ" v={formatJalaliDay(b.showtime.startsAt)} />
            <Row k="ساعت" v={formatTime(b.showtime.startsAt)} />
            <Row k="مشتری" v={b.customerName} />
            <Row k="مبلغ" v={formatToman(b.totalAmountToman)} />
            <Row k="وضعیت" v={b.status === "PAID" ? "معتبر" : "نامعتبر (لغو شده)"} />
            <div className="pt-1">
              <div className="mb-1 text-neutral-400">صندلی‌ها ({faNum(b.totalSeats)})</div>
              <ul className="flex flex-wrap gap-1.5" data-testid="ticket-seats">
                {b.items.map((i) => (
                  <li key={i.seatId} className={`rounded-lg border px-2 py-1 text-xs ${i.gender === "WOMAN" ? "border-pink-500/50 text-pink-200" : "border-sky-500/50 text-sky-200"}`}>
                    {i.label} · {i.gender === "WOMAN" ? "خانم" : "آقا"}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex flex-col items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ticket.qrDataUrl} alt="کد QR بلیت" className="h-40 w-40 rounded-xl bg-white p-1" />
            <div className="text-xs text-neutral-400">کد رهگیری</div>
            <div className="font-mono text-lg font-black tracking-widest" dir="ltr" data-testid="tracking-code">
              {ticket.trackingCode}
            </div>
            {ticket.usedAt && <div className="rounded-md bg-rose-950 px-2 py-1 text-xs text-rose-200">استفاده‌شده: {formatJalaliDateTime(ticket.usedAt)}</div>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-dashed border-white/20 p-4 no-print">
          <Button variant="secondary" onClick={() => window.print()}>
            چاپ بلیت
          </Button>
          <Link href="/my-bookings" className="rounded-xl bg-neutral-800 px-4 py-2.5 text-sm hover:bg-neutral-700">
            بلیت‌های من
          </Link>
        </div>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-white/5 pb-1">
      <span className="text-neutral-400">{k}</span>
      <span className="font-bold">{v}</span>
    </div>
  );
}
