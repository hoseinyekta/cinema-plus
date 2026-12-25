"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, inputCls } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/Toast";
import HallFallback from "@/features/hall3d/HallFallback";
import SeatMap2D, { SeatLegend } from "@/features/seatmap2d/SeatMap2D";
import { api, ApiClientError, errMessage } from "@/lib/api-client";
import type { HallDTO, SeatDTO, SeatType } from "@/lib/types";
import { hasWebGL2 } from "@/lib/webgl";

const Hall3D = dynamic(() => import("@/features/hall3d/Hall3D"), { ssr: false, loading: () => <Skeleton className="h-full w-full" /> });

export default function SeatEditor() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [draft, setDraft] = useState({ x: "0", y: "0", z: "0", type: "NORMAL" as SeatType, isActive: true });
  const [hf, setHf] = useState({ womenRowsCount: "", seatPitchX: "", rowPitchZ: "", firstRowZ: "", floorSlope: "" });

  useEffect(() => setWebgl(hasWebGL2()), []);
  const { data, isLoading } = useQuery({ queryKey: ["admin-hall-seats", id], queryFn: () => api<{ hall: HallDTO; seats: SeatDTO[] }>(`/admin/halls/${id}/seats`) });

  useEffect(() => {
    if (data) {
      setHf((f) => (f.womenRowsCount ? f : { womenRowsCount: String(data.hall.womenRowsCount), seatPitchX: String(data.hall.seatPitchX), rowPitchZ: String(data.hall.rowPitchZ), firstRowZ: String(data.hall.firstRowZ), floorSlope: String(data.hall.floorSlope) }));
    }
  }, [data]);

  const base = data?.seats.find((s) => s.id === sel) ?? null;
  useEffect(() => {
    if (base) setDraft({ x: String(base.x), y: String(base.y), z: String(base.z), type: base.type, isActive: base.active });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, data]);

  // پیش‌نمایش زنده: پیش‌نویس فرم روی صندلی اعمال می‌شود، قبل از ذخیره
  const seats = useMemo(() => {
    if (!data) return [];
    return data.seats.map((s) => {
      if (s.id !== sel) return s;
      const x = Number(draft.x), y = Number(draft.y), z = Number(draft.z);
      const active = draft.type === "DISABLED" ? false : draft.isActive;
      return { ...s, x: Number.isFinite(x) ? x : s.x, y: Number.isFinite(y) ? y : s.y, z: Number.isFinite(z) ? z : s.z, type: draft.type, active, status: active ? ("FREE" as const) : ("DISABLED" as const) };
    });
  }, [data, sel, draft]);

  const saveSeat = useMutation({
    mutationFn: () =>
      api(`/admin/seats/${sel}`, { method: "PATCH", body: { x: Number(draft.x), y: Number(draft.y), z: Number(draft.z), type: draft.type, isActive: draft.type === "DISABLED" ? false : draft.isActive } }),
    onSuccess: () => {
      toast.success("صندلی ذخیره شد.");
      qc.invalidateQueries({ queryKey: ["admin-hall-seats", id] });
    },
    onError: (e) => toast.error(errMessage(e)),
  });

  async function patchHall(body: Record<string, unknown>) {
    try {
      await api(`/admin/halls/${id}`, { method: "PATCH", body });
      toast.success("سالن به‌روزرسانی شد.");
      qc.invalidateQueries({ queryKey: ["admin-hall-seats", id] });
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "CONFIRM_REQUIRED") {
        if (confirm(e.message)) await patchHall({ ...body, confirm: true });
      } else toast.error(errMessage(e));
    }
  }

  if (isLoading || !data) return <Skeleton className="h-96 w-full" />;
  const hall = data.hall;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-black">
          ویرایشگر صندلی: {hall.cinemaName} - {hall.name}
        </h1>
        <Link href="/admin/cinemas" className="text-sm text-amber-300 underline">
          بازگشت
        </Link>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card className="p-2">
            <div className="aspect-[16/9] w-full overflow-hidden rounded-xl bg-black">
              {webgl === null ? null : webgl ? (
                <Hall3D hall={hall} seats={seats} selectedIds={sel ? [sel] : []} activeId={sel} hoverId={hover} onSeatClick={setSel} onSeatHover={setHover} />
              ) : (
                <HallFallback hall={hall} seats={seats} activeId={sel} />
              )}
            </div>
          </Card>
          <Card>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold">نقشه دوبعدی (برای انتخاب صندلی کلیک کنید)</h2>
              <SeatLegend />
            </div>
            <SeatMap2D hall={hall} seats={seats} selectedIds={sel ? [sel] : []} activeId={sel} hoverId={hover} onSeatClick={setSel} onSeatHover={setHover} showPrice={false} />
          </Card>
        </div>
        <div className="space-y-4">
          <Card className="space-y-3">
            <h2 className="font-bold">{base ? `صندلی ${base.label}` : "یک صندلی انتخاب کنید"}</h2>
            {base && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {(["x", "y", "z"] as const).map((k) => (
                    <Field key={k} label={k.toUpperCase()}>
                      <input className={inputCls} dir="ltr" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} data-testid={`seat-${k}`} />
                    </Field>
                  ))}
                </div>
                <Field label="نوع صندلی">
                  <select className={inputCls} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as SeatType })} data-testid="seat-type">
                    <option value="NORMAL">عادی</option>
                    <option value="WOMEN">ویژه خانم‌ها (صورتی)</option>
                    <option value="VIP">VIP</option>
                    <option value="DISABLED">غیرفعال</option>
                  </select>
                </Field>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={draft.type === "DISABLED" ? false : draft.isActive} disabled={draft.type === "DISABLED"} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} />
                  صندلی فعال است (خراب بودن = غیرفعال)
                </label>
                <Button onClick={() => saveSeat.mutate()} loading={saveSeat.isPending} className="w-full" data-testid="save-seat">
                  ذخیره صندلی
                </Button>
                <p className="text-xs text-neutral-500">تغییرات پیش از ذخیره در پیش‌نمایش زنده دیده می‌شود. صندلی‌های رزروشده در سانس‌ها تغییر نمی‌کنند.</p>
              </>
            )}
          </Card>
          <Card className="space-y-3">
            <h2 className="font-bold">تنظیمات سالن</h2>
            <Field label="تعداد ردیف‌های ویژه خانم‌ها (از آخر)">
              <input className={inputCls} inputMode="numeric" value={hf.womenRowsCount} onChange={(e) => setHf({ ...hf, womenRowsCount: e.target.value })} data-testid="women-rows" />
            </Field>
            <Button variant="secondary" className="w-full" onClick={() => patchHall({ womenRowsCount: Number(hf.womenRowsCount) })} data-testid="save-women-rows">
              اعمال ردیف‌های خانم‌ها
            </Button>
            <hr className="border-white/10" />
            <div className="grid grid-cols-2 gap-2">
              <Field label="فاصله ستون‌ها (x)">
                <input className={inputCls} value={hf.seatPitchX} onChange={(e) => setHf({ ...hf, seatPitchX: e.target.value })} />
              </Field>
              <Field label="فاصله ردیف‌ها (z)">
                <input className={inputCls} value={hf.rowPitchZ} onChange={(e) => setHf({ ...hf, rowPitchZ: e.target.value })} />
              </Field>
              <Field label="z ردیف اول">
                <input className={inputCls} value={hf.firstRowZ} onChange={(e) => setHf({ ...hf, firstRowZ: e.target.value })} />
              </Field>
              <Field label="شیب کف">
                <input className={inputCls} value={hf.floorSlope} onChange={(e) => setHf({ ...hf, floorSlope: e.target.value })} />
              </Field>
            </div>
            <Button
              variant="secondary"
              className="w-full"
              onClick={() =>
                confirm("مختصات همه صندلی‌ها از روی این پارامترها بازمحاسبه می‌شود و تنظیمات دستی قبلی از بین می‌رود. ادامه؟") &&
                patchHall({ seatPitchX: Number(hf.seatPitchX), rowPitchZ: Number(hf.rowPitchZ), firstRowZ: Number(hf.firstRowZ), floorSlope: Number(hf.floorSlope) })
              }
            >
              اعمال هندسه و بازمحاسبه مختصات
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
