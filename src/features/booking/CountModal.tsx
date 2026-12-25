"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { faNum } from "@/lib/format";

const MAX = 50;

function Counter({ label, value, onChange, id, testId }: { label: string; value: string; onChange: (v: string) => void; id: string; testId: string }) {
  const n = Number(value);
  const step = (d: number) => onChange(String(Math.max(0, (Number.isFinite(n) ? Math.trunc(n) : 0) + d)));
  return (
    <div className="rounded-xl border border-neutral-700 bg-neutral-900 p-3">
      <label htmlFor={id} className="mb-2 block text-sm text-neutral-300">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`کم کردن ${label}`} onClick={() => step(-1)} className="h-10 w-10 rounded-lg bg-neutral-800 text-xl hover:bg-neutral-700">
          −
        </button>
        <input
          id={id}
          data-testid={testId}
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))))}
          className="h-10 w-full rounded-lg border border-neutral-700 bg-neutral-950 text-center text-lg font-bold focus:border-amber-400 focus:outline-none"
        />
        <button type="button" aria-label={`افزودن ${label}`} onClick={() => step(1)} className="h-10 w-10 rounded-lg bg-neutral-800 text-xl hover:bg-neutral-700">
          +
        </button>
      </div>
    </div>
  );
}

export function CountModal({
  open,
  initialWomen,
  initialMen,
  hasSelection,
  dismissible,
  onConfirm,
  onClose,
}: {
  open: boolean;
  initialWomen: number;
  initialMen: number;
  hasSelection: boolean;
  dismissible: boolean;
  onConfirm: (women: number, men: number) => void;
  onClose: () => void;
}) {
  const [w, setW] = useState(String(initialWomen));
  const [m, setM] = useState(String(initialMen));
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (open) {
      setW(String(initialWomen));
      setM(String(initialMen));
      setConfirming(false);
    }
  }, [open, initialWomen, initialMen]);

  const wn = Number(w);
  const mn = Number(m);
  let error: string | null = null;
  if (w.trim() === "" || m.trim() === "" || !Number.isInteger(wn) || !Number.isInteger(mn) || wn < 0 || mn < 0) {
    error = "تعداد خانم‌ها و آقایان باید عدد صحیح و غیرمنفی باشد.";
  } else if (wn + mn < 1) {
    error = "حداقل یک بلیت باید انتخاب شود.";
  } else if (wn + mn > MAX) {
    error = `حداکثر ${faNum(MAX)} بلیت در هر رزرو مجاز است (مجموع فعلی: ${faNum(wn + mn)}).`;
  }
  const changed = wn !== initialWomen || mn !== initialMen;

  function submit() {
    if (error) return;
    if (hasSelection && changed && !confirming) {
      setConfirming(true);
      return;
    }
    onConfirm(wn, mn);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={dismissible}
      title="تعداد بلیت‌ها"
      footer={
        <>
          {dismissible && (
            <Button variant="ghost" onClick={onClose}>
              انصراف
            </Button>
          )}
          <Button onClick={submit} disabled={!!error} data-testid="count-confirm">
            {confirming ? "بله، انتخاب‌های قبلی پاک شود" : "تأیید و انتخاب صندلی"}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-neutral-300">تعداد خانم‌ها و آقایانی که می‌خواهند فیلم را ببینند مشخص کنید. ردیف‌های انتهایی سالن (صورتی) ویژه خانم‌هاست.</p>
      <div className="grid grid-cols-2 gap-3">
        <Counter id="women-count" testId="women-input" label="تعداد خانم‌ها" value={w} onChange={setW} />
        <Counter id="men-count" testId="men-input" label="تعداد آقایان" value={m} onChange={setM} />
      </div>
      <div className="mt-3 text-sm">
        مجموع بلیت‌ها: <b className="text-amber-300">{Number.isFinite(wn + mn) ? faNum(wn + mn) : "—"}</b>
      </div>
      {error && (
        <p className="mt-2 rounded-lg bg-rose-950 px-3 py-2 text-sm text-rose-300" role="alert" data-testid="count-error">
          {error}
        </p>
      )}
      {confirming && !error && (
        <p className="mt-2 rounded-lg bg-amber-950 px-3 py-2 text-sm text-amber-200" role="alert">
          با تغییر تعداد بلیت‌ها، صندلی‌هایی که تاکنون انتخاب کرده‌اید پاک می‌شود. ادامه می‌دهید؟
        </p>
      )}
    </Modal>
  );
}
