"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Poster from "@/components/Poster";
import { Button } from "@/components/ui/Button";
import { inputCls } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { api } from "@/lib/api-client";
import { faNum, formatDuration } from "@/lib/format";
import type { MovieDTO, Paged } from "@/lib/types";

const GENRES = ["درام", "کمدی", "اکشن", "هیجان‌انگیز", "انیمیشن", "علمی‌تخیلی", "ماجراجویی", "وحشت", "تاریخی", "خانوادگی", "عاشقانه", "جنایی"];

export default function HomePage() {
  const [status, setStatus] = useState<"now" | "upcoming">("now");
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [genre, setGenre] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setDq(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["movies", status, dq, genre, page],
    queryFn: () => api<Paged<MovieDTO>>("/movies", { query: { status, q: dq, genre, page, size: 12 } }),
    placeholderData: (prev) => prev,
  });
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;

  return (
    <div>
      <section className="relative mb-8 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-indigo-950 via-neutral-900 to-rose-950 p-6 sm:p-10">
        <div className="absolute -left-10 -top-10 h-56 w-56 rounded-full bg-amber-400/20 blur-3xl" />
        <div className="relative max-w-2xl">
          <h1 className="text-3xl font-black leading-tight sm:text-5xl">
            صندلی‌ات را <span className="text-amber-400">از همان‌جا ببین</span>، بعد رزرو کن
          </h1>
          <p className="mt-3 text-neutral-300">با نقشه سه‌بعدی سالن، زاویه دید هر صندلی را قبل از خرید تجربه کنید. رزرو گروهی هوشمند، ردیف‌های ویژه خانم‌ها و بلیت دیجیتال با QR.</p>
        </div>
      </section>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex rounded-xl bg-neutral-900 p-1" role="tablist" aria-label="وضعیت اکران">
          {(["now", "upcoming"] as const).map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={status === s}
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
              className={`rounded-lg px-4 py-2 text-sm ${status === s ? "bg-amber-400 font-bold text-black" : "text-neutral-300"}`}
            >
              {s === "now" ? "در حال اکران" : "به‌زودی"}
            </button>
          ))}
        </div>
        <input
          className={`${inputCls} max-w-xs`}
          placeholder="جستجوی نام فیلم…"
          aria-label="جستجوی فیلم"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select className={`${inputCls} max-w-[10rem]`} aria-label="ژانر" value={genre} onChange={(e) => { setGenre(e.target.value); setPage(1); }}>
          <option value="">همه ژانرها</option>
          {GENRES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="rounded-xl bg-rose-950 p-4 text-rose-300">خطا در دریافت فهرست فیلم‌ها</p>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {isLoading
          ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-[2/3]" />)
          : data?.items.map((m) => (
              <Link key={m.id} href={`/movies/${m.id}`} className="group overflow-hidden rounded-2xl border border-white/10 bg-neutral-900 transition hover:-translate-y-1 hover:border-amber-400/60" data-testid="movie-card">
                <Poster title={m.title} src={m.posterPath} className="aspect-[2/3] w-full" />
                <div className="p-3">
                  <h2 className="truncate font-bold group-hover:text-amber-300">{m.title}</h2>
                  <p className="mt-1 text-xs text-neutral-400">
                    {m.genres.join("، ")} · {formatDuration(m.durationMin)}
                  </p>
                  <span className="mt-2 inline-block rounded-md bg-white/10 px-2 py-0.5 text-[11px]">{m.ageRating}</span>
                </div>
              </Link>
            ))}
      </div>
      {data && data.items.length === 0 && <p className="mt-10 text-center text-neutral-400">فیلمی با این مشخصات پیدا نشد.</p>}

      {pages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-3">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            قبلی
          </Button>
          <span className="text-sm">
            صفحه {faNum(page)} از {faNum(pages)}
          </span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            بعدی
          </Button>
        </div>
      )}
    </div>
  );
}
