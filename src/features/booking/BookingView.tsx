"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Stepper } from "@/components/ui/Stepper";
import { toast } from "@/components/ui/Toast";
import { useMe } from "@/features/auth/useMe";
import HallFallback from "@/features/hall3d/HallFallback";
import SeatMap2D, { SeatLegend } from "@/features/seatmap2d/SeatMap2D";
import { api, ApiClientError, errMessage } from "@/lib/api-client";
import { faNum, formatJalaliDay, formatTime, formatToman } from "@/lib/format";
import type { SeatDTO, SeatMapDTO } from "@/lib/types";
import { hasWebGL2 } from "@/lib/webgl";
import { useBooking, type Proposal } from "@/store/booking";
import { CountModal } from "./CountModal";
import { HoldTimer } from "./HoldTimer";

const Hall3D = dynamic(() => import("@/features/hall3d/Hall3D"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full" />,
});

export default function BookingView({ showtimeId }: { showtimeId: number }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const st = useBooking();
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [countOpen, setCountOpen] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const restored = useRef(false);

  useEffect(() => {
    st.init(showtimeId);
    setWebgl(hasWebGL2());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showtimeId]);

  const { data, error, isLoading } = useQuery({
    queryKey: ["seat-map", showtimeId],
    queryFn: () => api<SeatMapDTO>(`/showtimes/${showtimeId}/seat-map`),
    refetchInterval: 5000,
  });

  const seats = useMemo(() => data?.seats ?? [], [data]);
  const byId = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);
  const N = st.women + st.men;
  const selected = st.selectedSeatIds;
  const pinkCount = selected.filter((id) => byId.get(id)?.type === "WOMEN").length;

  // بازیابی Hold فعال کاربر یا باز کردن مودال تعداد
  useEffect(() => {
    if (!data || restored.current || st.showtimeId !== showtimeId) return;
    restored.current = true;
    if (data.myHold && !st.countsSet) {
      st.setCounts(data.myHold.women, data.myHold.men);
      st.setSelected(data.myHold.seatIds);
      st.setMode("manual");
    } else if (!st.countsSet) {
      setCountOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, st.showtimeId]);

  // حذف صندلی‌هایی که دیگر در دسترس نیستند
  useEffect(() => {
    if (!data || !selected.length) return;
    const bad = selected.filter((id) => {
      const s = byId.get(id);
      return !s || (s.status !== "FREE" && s.status !== "MINE");
    });
    if (bad.length) {
      st.setSelected(selected.filter((id) => !bad.includes(id)));
      st.setProposal(null);
      toast.error("برخی از صندلی‌های انتخابی توسط دیگری رزرو شدند و از انتخاب شما حذف شد.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const allocate = useMutation({
    mutationFn: (anchor: number) =>
      api<Proposal>(`/showtimes/${showtimeId}/allocate`, { body: { anchorSeatId: anchor, women: st.women, men: st.men } }),
    onSuccess: (r) => {
      st.setSelected(r.seats.map((s) => s.seatId));
      st.setProposal(r);
      st.setActive(r.anchorSeatId);
      r.warnings.forEach((w) => toast.info(w));
    },
    onError: (e) => toast.error(errMessage(e)),
  });

  const hold = useMutation({
    mutationFn: () => api(`/showtimes/${showtimeId}/holds`, { body: { seatIds: selected, women: st.women, men: st.men } }),
    onSuccess: () => {
      toast.success("صندلی‌ها برای شما نگه داشته شد.");
      qc.invalidateQueries({ queryKey: ["seat-map", showtimeId] });
      router.push(`/checkout/${showtimeId}`);
    },
    onError: (e) => {
      if (e instanceof ApiClientError && e.status === 401) {
        toast.info("برای ادامه ابتدا وارد حساب کاربری شوید.");
        router.push(`/auth?next=${encodeURIComponent(`/booking/${showtimeId}`)}`);
        return;
      }
      toast.error(errMessage(e));
      if (e instanceof ApiClientError && e.code === "SEAT_CONFLICT") {
        st.clearSelection();
        qc.invalidateQueries({ queryKey: ["seat-map", showtimeId] });
      }
    },
  });

  function toggleManual(seat: SeatDTO) {
    if (selected.includes(seat.id)) {
      st.setSelected(selected.filter((x) => x !== seat.id));
      st.setProposal(null);
      return;
    }
    if (selected.length >= N) {
      toast.error(`حداکثر ${faNum(N)} صندلی می‌توانید انتخاب کنید.`);
      return;
    }
    if (seat.type === "WOMEN" && pinkCount >= st.women) {
      toast.error("تعداد صندلی‌های صورتی نمی‌تواند از تعداد خانم‌ها بیشتر باشد.");
      return;
    }
    st.setSelected([...selected, seat.id]);
    st.setProposal(null);
  }

  function onSeatClick(id: number) {
    const seat = byId.get(id);
    if (!seat) return;
    if (!st.countsSet) {
      setCountOpen(true);
      return;
    }
    if (seat.status !== "FREE" && seat.status !== "MINE") {
      toast.error(seat.status === "BOOKED" ? "این صندلی قبلاً رزرو شده است." : seat.status === "HELD" ? "این صندلی در حال رزرو توسط شخص دیگری است." : "این صندلی غیرفعال است.");
      return;
    }
    if (seat.type === "WOMEN" && st.women === 0) {
      toast.error("این صندلی ویژه خانم‌هاست و آقایان نمی‌توانند آن را انتخاب کنند.");
      return;
    }
    st.setActive(id); // دوربین سه‌بعدی به همین صندلی می‌رود
    if (N >= 2 && st.mode === "group") allocate.mutate(id);
    else toggleManual(seat);
  }

  function stepSeat(dir: 1 | -1) {
    if (!selected.length) return;
    const i = selected.indexOf(st.activeSeatId ?? -1);
    const next = i < 0 ? selected[0] : selected[(i + dir + selected.length) % selected.length];
    st.setActive(next);
  }

  const total = selected.reduce((s, id) => s + (byId.get(id)?.price ?? 0), 0);
  const complete = N > 0 && selected.length === N;
  const genderOf = new Map(st.proposal?.seats.map((s) => [s.seatId, s.gender]) ?? []);
  const activeSeat = st.activeSeatId ? byId.get(st.activeSeatId) : null;

  if (error) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <p className="mb-3 text-rose-300">{errMessage(error)}</p>
        <Link href="/" className="text-amber-300 underline">
          بازگشت به فهرست فیلم‌ها
        </Link>
      </Card>
    );
  }

  return (
    <div>
      <Stepper steps={["انتخاب فیلم و سانس", "انتخاب صندلی", "پرداخت", "دریافت بلیت"]} current={1} />
      <Card className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {data ? (
          <div>
            <h1 className="text-xl font-black">{data.showtime.movieTitle}</h1>
            <p className="text-sm text-neutral-400">
              {data.hall.cinemaName} - {data.hall.name} | {formatJalaliDay(data.showtime.startsAt)} ساعت {formatTime(data.showtime.startsAt)}
            </p>
          </div>
        ) : (
          <Skeleton className="h-12 w-64" />
        )}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {st.countsSet && (
            <span className="rounded-lg bg-neutral-800 px-3 py-1.5" data-testid="counts-summary">
              <span className="text-pink-300">{faNum(st.women)} خانم</span> · <span className="text-sky-300">{faNum(st.men)} آقا</span> · مجموع {faNum(N)}
            </span>
          )}
          <Button variant="secondary" onClick={() => setCountOpen(true)} data-testid="change-counts">
            تغییر تعداد
          </Button>
          {data?.myHold && <HoldTimer expiresAt={data.myHold.expiresAt} serverTime={data.serverTime} onExpire={() => qc.invalidateQueries({ queryKey: ["seat-map", showtimeId] })} />}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="p-2">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-black">
              {isLoading || !data || webgl === null ? (
                <Skeleton className="h-full w-full" />
              ) : webgl ? (
                <Hall3D
                  hall={data.hall}
                  seats={seats}
                  selectedIds={selected}
                  activeId={st.activeSeatId}
                  hoverId={st.hoverSeatId}
                  onSeatClick={onSeatClick}
                  onSeatHover={st.setHover}
                  onTransition={setTransitioning}
                />
              ) : (
                <HallFallback hall={data.hall} seats={seats} activeId={st.activeSeatId} />
              )}
              {transitioning && <div className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-amber-400/40" aria-hidden />}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-sm">
              <div className="text-neutral-300" data-testid="active-seat">
                {activeSeat ? (
                  <>
                    دید از صندلی <b className="text-amber-300">{activeSeat.label}</b> (ردیف {faNum(activeSeat.row)}، ستون {faNum(activeSeat.col)})
                  </>
                ) : (
                  "یک صندلی را انتخاب کنید تا دید آن را ببینید. برای چرخش، درگ کنید."
                )}
              </div>
              <div className="flex gap-1">
                <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => stepSeat(-1)} disabled={!selected.length || transitioning} data-testid="prev-seat">
                  ‹ قبلی
                </Button>
                <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => stepSeat(1)} disabled={!selected.length || transitioning} data-testid="next-seat">
                  بعدی ›
                </Button>
                <Button variant="ghost" className="!px-3 !py-1.5" onClick={() => st.setActive(null)} disabled={transitioning}>
                  نمای کلی
                </Button>
              </div>
            </div>
          </Card>

          <Card>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold">نقشه صندلی‌ها</h2>
              <SeatLegend />
            </div>
            {data ? (
              <SeatMap2D
                hall={data.hall}
                seats={seats}
                selectedIds={selected}
                activeId={st.activeSeatId}
                hoverId={st.hoverSeatId}
                onSeatClick={onSeatClick}
                onSeatHover={st.setHover}
              />
            ) : (
              <Skeleton className="h-72 w-full" />
            )}
          </Card>
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Card className="space-y-4">
            <h2 className="font-bold">انتخاب شما</h2>
            {N >= 2 ? (
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-neutral-900 p-1 text-xs" role="tablist" aria-label="حالت انتخاب">
                <button type="button" role="tab" aria-selected={st.mode === "group"} onClick={() => st.setMode("group")} className={`rounded-lg px-2 py-2 ${st.mode === "group" ? "bg-amber-400 font-bold text-black" : "text-neutral-300"}`} data-testid="mode-group">
                  جای‌دهی گروهی
                </button>
                <button type="button" role="tab" aria-selected={st.mode === "manual"} onClick={() => st.setMode("manual")} className={`rounded-lg px-2 py-2 ${st.mode === "manual" ? "bg-amber-400 font-bold text-black" : "text-neutral-300"}`} data-testid="mode-manual">
                  انتخاب دستی
                </button>
              </div>
            ) : (
              <p className="text-xs text-neutral-400">برای یک بلیت، صندلی را مستقیم انتخاب کنید.</p>
            )}
            <p className="text-xs leading-6 text-neutral-400">
              {N >= 2 && st.mode === "group"
                ? "روی یک صندلی (لنگر) کلیک کنید؛ سیستم گروه شما را کنار هم می‌نشاند. با کلیک روی لنگر دیگر، پیشنهاد دوباره محاسبه می‌شود."
                : `صندلی‌ها را یکی‌یکی انتخاب کنید. حداکثر ${faNum(N)} صندلی که حداکثر ${faNum(st.women)} تای آن صورتی باشد.`}
            </p>

            <div>
              <div className="mb-1 flex justify-between text-sm">
                <span>
                  صندلی‌ها ({faNum(selected.length)} از {faNum(N)})
                </span>
                {pinkCount > 0 && <span className="text-pink-300">{faNum(pinkCount)} صورتی</span>}
              </div>
              {selected.length === 0 ? (
                <p className="rounded-lg border border-dashed border-neutral-700 p-3 text-center text-xs text-neutral-500">هنوز صندلی انتخاب نشده است</p>
              ) : (
                <ul className="flex flex-wrap gap-1.5" data-testid="selected-list">
                  {selected.map((id) => {
                    const s = byId.get(id);
                    if (!s) return null;
                    const g = genderOf.get(id);
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          onClick={() => st.setActive(id)}
                          className={`rounded-lg border px-2 py-1 text-xs ${st.activeSeatId === id ? "border-white bg-white/10" : "border-neutral-700"} ${s.type === "WOMEN" ? "text-pink-300" : "text-sky-200"}`}
                        >
                          {s.label}
                          {g ? ` · ${g === "WOMAN" ? "خانم" : "آقا"}` : ""}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {st.proposal && st.proposal.rowSummary.length > 0 && (
                <p className="mt-2 text-xs text-neutral-400">
                  ردیف‌ها: {st.proposal.rowSummary.map((r) => `${r.rowLabel} (${faNum(r.count)})`).join("، ")}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-white/10 pt-3 text-sm">
              <span>جمع مبلغ</span>
              <b className="text-lg text-emerald-300" data-testid="total-price">
                {formatToman(total)}
              </b>
            </div>
            <div className="flex flex-col gap-2">
              <Button
                onClick={() => (me === null ? router.push(`/auth?next=${encodeURIComponent(`/booking/${showtimeId}`)}`) : hold.mutate())}
                disabled={!complete || allocate.isPending}
                loading={hold.isPending}
                data-testid="hold-confirm"
              >
                تأیید و نگهداری صندلی‌ها
              </Button>
              {data?.myHold && !selected.length && (
                <Link href={`/checkout/${showtimeId}`} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-center text-sm font-bold text-white hover:bg-emerald-500">
                  ادامه به پرداخت (صندلی‌های نگه‌داشته‌شده)
                </Link>
              )}
              <Button variant="ghost" onClick={st.clearSelection} disabled={!selected.length}>
                پاک کردن انتخاب
              </Button>
            </div>
            {!complete && N > 0 && <p className="text-xs text-amber-300">برای ادامه باید دقیقاً {faNum(N)} صندلی انتخاب شود.</p>}
          </Card>
        </aside>
      </div>

      <CountModal
        open={countOpen}
        initialWomen={st.women}
        initialMen={st.men}
        hasSelection={selected.length > 0}
        dismissible={st.countsSet}
        onClose={() => setCountOpen(false)}
        onConfirm={(w, m) => {
          st.setCounts(w, m);
          st.setMode(w + m >= 2 ? "group" : "manual");
          setCountOpen(false);
        }}
      />
    </div>
  );
}
