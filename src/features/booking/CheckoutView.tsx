"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, inputCls } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { Stepper } from "@/components/ui/Stepper";
import { toast } from "@/components/ui/Toast";
import { useMe } from "@/features/auth/useMe";
import { api, ApiClientError, errMessage } from "@/lib/api-client";
import { faNum, formatJalaliDay, formatTime, formatToman } from "@/lib/format";
import type { SeatMapDTO } from "@/lib/types";
import { useBooking } from "@/store/booking";
import { HoldTimer } from "./HoldTimer";

export default function CheckoutView({ showtimeId }: { showtimeId: number }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: me, isLoading: meLoading } = useMe();
  const { data, isLoading } = useQuery({
    queryKey: ["seat-map", showtimeId],
    queryFn: () => api<SeatMapDTO>(`/showtimes/${showtimeId}/seat-map`),
    refetchInterval: 15000,
  });
  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const paying = useRef(false);
  const hasHold = useRef(false);
  const reset = useBooking((s) => s.reset);

  useEffect(() => {
    if (me) setForm((f) => ({ name: f.name || me.name, phone: f.phone || me.phone, email: f.email || me.email || "" }));
  }, [me]);

  useEffect(() => {
    if (!meLoading && me === null) router.replace(`/auth?next=${encodeURIComponent(`/checkout/${showtimeId}`)}`);
  }, [me, meLoading, router, showtimeId]);

  const held = useMemo(() => (data ? data.seats.filter((s) => data.myHold?.seatIds.includes(s.id)) : []), [data]);
  const total = held.reduce((s, x) => s + x.price, 0);
  hasHold.current = held.length > 0;

  // با بستن صفحه (مگر در حال انتقال به درگاه)، Hold آزاد می‌شود
  useEffect(() => {
    const h = () => {
      if (!paying.current && hasHold.current) {
        fetch(`/api/v1/showtimes/${showtimeId}/holds`, { method: "DELETE", keepalive: true, credentials: "same-origin" });
      }
    };
    window.addEventListener("pagehide", h);
    return () => window.removeEventListener("pagehide", h);
  }, [showtimeId]);

  function validate() {
    const e: Record<string, string> = {};
    if (form.name.trim().length < 2) e.name = "نام را وارد کنید (حداقل ۲ نویسه)";
    if (!/^09\d{9}$/.test(form.phone)) e.phone = "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد";
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) e.email = "ایمیل نامعتبر است";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function pay() {
    if (!validate()) return;
    setBusy(true);
    try {
      const b = await api<{ id: number }>("/bookings", { body: { showtimeId, customer: { name: form.name.trim(), phone: form.phone, email: form.email } } });
      const p = await api<{ payUrl: string }>(`/payments/${b.id}/start`, { method: "POST", body: {} });
      paying.current = true;
      reset();
      window.location.assign(p.payUrl);
    } catch (e) {
      setBusy(false);
      toast.error(errMessage(e));
      if (e instanceof ApiClientError && (e.code === "HOLD_EXPIRED" || e.status === 409)) {
        qc.invalidateQueries({ queryKey: ["seat-map", showtimeId] });
      }
    }
  }

  async function cancel() {
    await api(`/showtimes/${showtimeId}/holds`, { method: "DELETE" }).catch(() => undefined);
    reset();
    qc.invalidateQueries({ queryKey: ["seat-map", showtimeId] });
    router.push(`/booking/${showtimeId}`);
  }

  if (isLoading || meLoading) return <Skeleton className="mx-auto h-96 max-w-3xl" />;

  if (!data?.myHold || held.length === 0) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <h1 className="mb-2 text-lg font-bold">صندلی نگه‌داشته‌شده‌ای وجود ندارد</h1>
        <p className="mb-4 text-sm text-neutral-400">مهلت نگهداری صندلی‌ها تمام شده یا هنوز صندلی انتخاب نکرده‌اید.</p>
        <Link href={`/booking/${showtimeId}`} className="rounded-xl bg-amber-400 px-4 py-2.5 font-bold text-black">
          انتخاب مجدد صندلی
        </Link>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Stepper steps={["انتخاب فیلم و سانس", "انتخاب صندلی", "پرداخت", "دریافت بلیت"]} current={2} />
      <div className="grid gap-4 md:grid-cols-5">
        <Card className="space-y-3 md:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg font-black">اطلاعات خریدار</h1>
            <HoldTimer expiresAt={data.myHold.expiresAt} serverTime={data.serverTime} onExpire={() => qc.invalidateQueries({ queryKey: ["seat-map", showtimeId] })} />
          </div>
          <Field label="نام و نام خانوادگی" error={errors.name}>
            <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="cust-name" />
          </Field>
          <Field label="شماره موبایل" error={errors.phone} hint="بلیت به این شماره مرتبط می‌شود">
            <input className={inputCls} inputMode="numeric" dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} data-testid="cust-phone" />
          </Field>
          <Field label="ایمیل (اختیاری)" error={errors.email}>
            <input className={inputCls} dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button onClick={pay} loading={busy} data-testid="pay-button">
              پرداخت {formatToman(total)}
            </Button>
            <Button variant="ghost" onClick={cancel} disabled={busy}>
              انصراف و آزادسازی صندلی‌ها
            </Button>
          </div>
        </Card>
        <Card className="space-y-3 md:col-span-2">
          <h2 className="font-bold">خلاصه سفارش</h2>
          <div className="text-sm text-neutral-300">
            <div className="font-bold text-amber-300">{data.showtime.movieTitle}</div>
            <div>
              {data.hall.cinemaName} - {data.hall.name}
            </div>
            <div>
              {formatJalaliDay(data.showtime.startsAt)} ساعت {formatTime(data.showtime.startsAt)}
            </div>
            <div className="mt-1">
              {faNum(data.myHold.women)} خانم · {faNum(data.myHold.men)} آقا
            </div>
          </div>
          <ul className="divide-y divide-white/10 text-sm">
            {held.map((s) => (
              <li key={s.id} className="flex justify-between py-1.5">
                <span className={s.type === "WOMEN" ? "text-pink-300" : ""}>
                  صندلی {s.label} {s.type === "WOMEN" ? "(ویژه خانم‌ها)" : ""}
                </span>
                <span>{formatToman(s.price)}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t border-white/10 pt-2 font-bold">
            <span>مبلغ قابل پرداخت</span>
            <span className="text-emerald-300" data-testid="checkout-total">
              {formatToman(total)}
            </span>
          </div>
          <p className="text-xs text-neutral-500">قیمت نهایی در سرور محاسبه و هنگام ثبت رزرو قطعی می‌شود.</p>
        </Card>
      </div>
    </div>
  );
}
