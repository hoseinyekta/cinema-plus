"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, inputCls } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { useMe } from "@/features/auth/useMe";
import { api, errMessage } from "@/lib/api-client";
import { formatJalaliDateTime, formatToman } from "@/lib/format";
import type { BookingDTO } from "@/lib/types";

interface VerifyRes {
  valid: boolean;
  message?: string;
  reason?: string;
  alreadyUsed?: boolean;
  usedAt?: string | null;
  signatureChecked?: boolean;
  booking?: BookingDTO;
}

export default function VerifyPage() {
  const { data: me, isLoading } = useMe();
  const [value, setValue] = useState("");
  const [res, setRes] = useState<VerifyRes | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(markUsed: boolean) {
    setBusy(true);
    try {
      const v = value.trim();
      const body = v.startsWith("cp1.") ? { payload: v, markUsed } : { trackingCode: v, markUsed };
      setRes(await api<VerifyRes>("/tickets/verify", { body }));
      if (markUsed) toast.success("ورود ثبت شد.");
    } catch (e) {
      toast.error(errMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return null;
  if (!me || (me.role !== "staff" && me.role !== "admin")) {
    return <Card className="mx-auto max-w-md text-center">این بخش فقط برای مسئولان ورودی و مدیران است.</Card>;
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-black">بررسی بلیت</h1>
      <Card className="space-y-3">
        <Field label="محتوای QR (cp1.…) یا کد رهگیری ۱۰ نویسه‌ای">
          <input className={inputCls} dir="ltr" value={value} onChange={(e) => setValue(e.target.value)} data-testid="verify-input" />
        </Field>
        <div className="flex gap-2">
          <Button onClick={() => run(false)} loading={busy} disabled={!value.trim()} data-testid="verify-check">
            بررسی
          </Button>
          <Button variant="secondary" onClick={() => run(true)} disabled={busy || !value.trim()}>
            بررسی و ثبت ورود
          </Button>
        </div>
      </Card>
      {res && (
        <Card className={res.valid ? (res.alreadyUsed ? "border-amber-500" : "border-emerald-500") : "border-rose-500"} data-testid="verify-result">
          {res.valid && res.booking ? (
            <div className="space-y-1 text-sm">
              <div className={`text-lg font-black ${res.alreadyUsed ? "text-amber-300" : "text-emerald-300"}`}>
                {res.alreadyUsed ? "⚠️ این بلیت قبلاً استفاده شده است" : "✅ بلیت معتبر است"}
              </div>
              {res.alreadyUsed && res.usedAt && <div>زمان استفاده: {formatJalaliDateTime(res.usedAt)}</div>}
              <div>فیلم: {res.booking.showtime.movieTitle}</div>
              <div>زمان: {formatJalaliDateTime(res.booking.showtime.startsAt)}</div>
              <div>سالن: {res.booking.showtime.hallName}</div>
              <div>صندلی‌ها: {res.booking.items.map((i) => `${i.label} (${i.gender === "WOMAN" ? "خانم" : "آقا"})`).join("، ")}</div>
              <div>مبلغ: {formatToman(res.booking.totalAmountToman)}</div>
              <div className="text-xs text-neutral-400">{res.signatureChecked ? "امضای QR تأیید شد." : "بررسی با کد رهگیری (بدون امضا)."}</div>
            </div>
          ) : (
            <div className="font-bold text-rose-300">❌ {res.message ?? "بلیت نامعتبر است"}</div>
          )}
        </Card>
      )}
    </div>
  );
}
