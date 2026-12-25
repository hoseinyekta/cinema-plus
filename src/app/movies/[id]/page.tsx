"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Poster from "@/components/Poster";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Stepper } from "@/components/ui/Stepper";
import { api } from "@/lib/api-client";
import { addDaysISO, faNum, formatDuration, formatJalaliDate, formatJalaliShort, formatTime, formatToman, isoDayToDate, tehranISODate } from "@/lib/format";
import type { MovieDTO } from "@/lib/types";

interface ShowtimeItem {
  id: number;
  startsAt: string;
  hallName: string;
  cinemaId: number;
  cinemaName: string;
  city: string;
  freeSeats: number;
  fromPrice: number | null;
}

export default function MoviePage() {
  const { id } = useParams<{ id: string }>();
  const days = useMemo(() => {
    const t = tehranISODate(new Date());
    return Array.from({ length: 7 }, (_, i) => addDaysISO(t, i));
  }, []);
  const [day, setDay] = useState(days[0]);

  const movie = useQuery({ queryKey: ["movie", id], queryFn: () => api<MovieDTO>(`/movies/${id}`) });
  const times = useQuery({
    queryKey: ["showtimes", id, day],
    queryFn: () => api<{ items: ShowtimeItem[] }>(`/movies/${id}/showtimes`, { query: { date: day } }),
  });

  const grouped = useMemo(() => {
    const m = new Map<string, ShowtimeItem[]>();
    for (const s of times.data?.items ?? []) m.set(s.cinemaName, [...(m.get(s.cinemaName) ?? []), s]);
    return Array.from(m.entries());
  }, [times.data]);

  if (movie.isLoading) return <Skeleton className="h-96 w-full" />;
  if (movie.error || !movie.data) {
    return (
      <Card className="mx-auto max-w-md text-center">
        فیلم یافت نشد.{" "}
        <Link href="/" className="text-amber-300 underline">
          بازگشت
        </Link>
      </Card>
    );
  }
  const m = movie.data;

  return (
    <div>
      <Stepper steps={["انتخاب فیلم و سانس", "انتخاب صندلی", "پرداخت", "دریافت بلیت"]} current={0} />
      <div className="grid gap-6 md:grid-cols-3">
        <div>
          <Poster title={m.title} src={m.posterPath} className="aspect-[2/3] w-full rounded-2xl border border-white/10" />
        </div>
        <div className="md:col-span-2">
          <h1 className="text-3xl font-black">{m.title}</h1>
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            {m.genres.map((g) => (
              <span key={g} className="rounded-full bg-white/10 px-3 py-1">
                {g}
              </span>
            ))}
            <span className="rounded-full bg-amber-400/20 px-3 py-1 text-amber-200">{m.ageRating}</span>
            <span className="rounded-full bg-white/10 px-3 py-1">{formatDuration(m.durationMin)}</span>
            {m.releaseDate && <span className="rounded-full bg-white/10 px-3 py-1">اکران: {formatJalaliDate(m.releaseDate)}</span>}
          </div>
          <p className="mt-4 leading-8 text-neutral-300">{m.synopsis}</p>
          {m.cast.length > 0 && (
            <p className="mt-3 text-sm text-neutral-400">
              <b className="text-neutral-200">بازیگران: </b>
              {m.cast.map((c) => c.name).join("، ")}
            </p>
          )}

          <h2 className="mb-3 mt-8 text-lg font-bold">سانس‌ها</h2>
          {m.releaseStatus === "upcoming" && <p className="mb-3 rounded-xl bg-sky-950 p-3 text-sm text-sky-200">این فیلم به‌زودی اکران می‌شود.</p>}
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="انتخاب روز">
            {days.map((d) => (
              <button
                key={d}
                role="tab"
                aria-selected={d === day}
                onClick={() => setDay(d)}
                className={`shrink-0 rounded-xl border px-3 py-2 text-sm ${d === day ? "border-amber-400 bg-amber-400 font-bold text-black" : "border-neutral-700 text-neutral-300"}`}
              >
                {formatJalaliShort(isoDayToDate(d))}
              </button>
            ))}
          </div>
          {times.isLoading ? (
            <Skeleton className="h-28 w-full" />
          ) : grouped.length === 0 ? (
            <p className="rounded-xl border border-dashed border-neutral-700 p-6 text-center text-neutral-400">برای این روز سانسی ثبت نشده است.</p>
          ) : (
            <div className="space-y-4">
              {grouped.map(([cinema, list]) => (
                <Card key={cinema}>
                  <h3 className="mb-3 font-bold text-amber-300">
                    {cinema} <span className="text-xs font-normal text-neutral-400">({list[0].city})</span>
                  </h3>
                  <div className="flex flex-wrap gap-3">
                    {list.map((s) => (
                      <Link
                        key={s.id}
                        href={`/booking/${s.id}`}
                        data-testid="showtime-link"
                        className={`rounded-xl border px-4 py-3 text-center transition hover:border-amber-400 ${s.freeSeats === 0 ? "pointer-events-none border-neutral-800 opacity-50" : "border-neutral-700"}`}
                      >
                        <div className="text-lg font-black">{formatTime(s.startsAt)}</div>
                        <div className="text-xs text-neutral-400">{s.hallName}</div>
                        <div className="text-xs text-emerald-300">{s.freeSeats === 0 ? "ظرفیت تکمیل" : `${faNum(s.freeSeats)} صندلی خالی`}</div>
                        {s.fromPrice != null && <div className="text-[11px] text-neutral-500">از {formatToman(s.fromPrice)}</div>}
                      </Link>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
