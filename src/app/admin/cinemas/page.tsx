"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Field, inputCls } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";
import { PageTitle, Table, Td } from "@/features/admin/ui";
import { api, errMessage } from "@/lib/api-client";
import { faNum } from "@/lib/format";
import type { Paged } from "@/lib/types";

interface Cinema {
  id: number;
  name: string;
  city: string;
  address: string;
}
interface HallRow {
  id: number;
  cinemaId: number;
  cinemaName: string;
  name: string;
  rowsCount: number;
  colsCount: number;
  womenRowsCount: number;
}

const hallBlank = {
  cinemaId: "",
  name: "",
  rows: "10",
  cols: "16",
  aisles: "8:1.2",
  womenRowsCount: "3",
  screenWidth: "12",
  screenHeight: "5.5",
  screenBottomY: "1",
  screenZ: "0",
  defaultPriceToman: "150000",
};

export default function AdminCinemas() {
  const qc = useQueryClient();
  const cinemas = useQuery({ queryKey: ["admin-cinemas"], queryFn: () => api<Paged<Cinema>>("/admin/cinemas", { query: { size: 100 } }) });
  const halls = useQuery({ queryKey: ["admin-halls"], queryFn: () => api<Paged<HallRow>>("/admin/halls") });
  const [cform, setCform] = useState<Partial<Cinema> | null>(null);
  const [hform, setHform] = useState<typeof hallBlank | null>(null);

  const saveCinema = useMutation({
    mutationFn: (c: Partial<Cinema>) => {
      const body = { name: c.name, city: c.city, address: c.address ?? "" };
      return c.id ? api(`/admin/cinemas/${c.id}`, { method: "PATCH", body }) : api("/admin/cinemas", { body });
    },
    onSuccess: () => {
      toast.success("سینما ذخیره شد.");
      setCform(null);
      qc.invalidateQueries({ queryKey: ["admin-cinemas"] });
    },
    onError: (e) => toast.error(errMessage(e)),
  });
  const delCinema = useMutation({
    mutationFn: (id: number) => api(`/admin/cinemas/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-cinemas"] });
      qc.invalidateQueries({ queryKey: ["admin-halls"] });
    },
    onError: (e) => toast.error(errMessage(e)),
  });
  const delHall = useMutation({
    mutationFn: (id: number) => api(`/admin/halls/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("سالن حذف شد.");
      qc.invalidateQueries({ queryKey: ["admin-halls"] });
    },
    onError: (e) => toast.error(errMessage(e)),
  });
  const createHall = useMutation({
    mutationFn: (h: typeof hallBlank) => {
      const aisles = h.aisles
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => {
          const [a, w] = s.split(":");
          return { afterCol: Number(a), width: Number(w) };
        });
      return api("/admin/halls", {
        body: {
          cinemaId: Number(h.cinemaId),
          name: h.name,
          rows: Number(h.rows),
          cols: Number(h.cols),
          aisles,
          womenRowsCount: Number(h.womenRowsCount),
          screenWidth: Number(h.screenWidth),
          screenHeight: Number(h.screenHeight),
          screenBottomY: Number(h.screenBottomY),
          screenZ: Number(h.screenZ),
          defaultPriceToman: Number(h.defaultPriceToman),
        },
      });
    },
    onSuccess: () => {
      toast.success("سالن و صندلی‌ها ساخته شد.");
      setHform(null);
      qc.invalidateQueries({ queryKey: ["admin-halls"] });
    },
    onError: (e) => toast.error(errMessage(e)),
  });

  const hs = (k: keyof typeof hallBlank) => ({
    className: inputCls,
    value: hform?.[k] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => hform && setHform({ ...hform, [k]: e.target.value }),
  });

  return (
    <div className="space-y-8">
      <section>
        <PageTitle actions={<Button onClick={() => setCform({ name: "", city: "تهران", address: "" })}>افزودن سینما</Button>}>سینماها</PageTitle>
        <Table head={["نام", "شهر", "آدرس", "عملیات"]} empty={cinemas.data?.items.length === 0}>
          {cinemas.data?.items.map((c) => (
            <tr key={c.id}>
              <Td className="font-bold">{c.name}</Td>
              <Td>{c.city}</Td>
              <Td>{c.address}</Td>
              <Td>
                <div className="flex gap-1">
                  <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setCform(c)}>
                    ویرایش
                  </Button>
                  <Button variant="danger" className="!px-3 !py-1.5" onClick={() => confirm("سینما حذف شود؟ (سالن‌های آن نیز حذف می‌شود)") && delCinema.mutate(c.id)}>
                    حذف
                  </Button>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      </section>

      <section>
        <PageTitle actions={<Button onClick={() => setHform({ ...hallBlank, cinemaId: String(cinemas.data?.items[0]?.id ?? "") })} data-testid="add-hall">ایجاد سالن (ویزارد)</Button>}>سالن‌ها</PageTitle>
        <Table head={["سینما", "سالن", "ابعاد", "ردیف‌های خانم‌ها", "عملیات"]} empty={halls.data?.items.length === 0}>
          {halls.data?.items.map((h) => (
            <tr key={h.id}>
              <Td>{h.cinemaName}</Td>
              <Td className="font-bold">{h.name}</Td>
              <Td>
                {faNum(h.rowsCount)} ردیف × {faNum(h.colsCount)} ستون
              </Td>
              <Td>{faNum(h.womenRowsCount)}</Td>
              <Td>
                <div className="flex gap-1">
                  <Link href={`/admin/halls/${h.id}`} className="rounded-xl bg-amber-400 px-3 py-1.5 text-sm font-bold text-black">
                    ویرایشگر صندلی
                  </Link>
                  <Button variant="danger" className="!px-3 !py-1.5" onClick={() => confirm(`سالن «${h.name}» با همه صندلی‌ها و سانس‌ها حذف شود؟`) && delHall.mutate(h.id)}>
                    حذف
                  </Button>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      </section>

      <Modal
        open={!!cform}
        onClose={() => setCform(null)}
        title={cform?.id ? "ویرایش سینما" : "افزودن سینما"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCform(null)}>
              انصراف
            </Button>
            <Button onClick={() => cform && saveCinema.mutate(cform)} loading={saveCinema.isPending}>
              ذخیره
            </Button>
          </>
        }
      >
        {cform && (
          <div className="space-y-3">
            <Field label="نام سینما">
              <input className={inputCls} value={cform.name ?? ""} onChange={(e) => setCform({ ...cform, name: e.target.value })} />
            </Field>
            <Field label="شهر">
              <input className={inputCls} value={cform.city ?? ""} onChange={(e) => setCform({ ...cform, city: e.target.value })} />
            </Field>
            <Field label="آدرس">
              <input className={inputCls} value={cform.address ?? ""} onChange={(e) => setCform({ ...cform, address: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={!!hform}
        onClose={() => setHform(null)}
        title="ویزارد ایجاد سالن"
        footer={
          <>
            <Button variant="ghost" onClick={() => setHform(null)}>
              انصراف
            </Button>
            <Button onClick={() => hform && createHall.mutate(hform)} loading={createHall.isPending} data-testid="create-hall">
              ساخت سالن و صندلی‌ها
            </Button>
          </>
        }
      >
        {hform && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="سینما">
              <select {...hs("cinemaId")}>
                {cinemas.data?.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="نام سالن">
              <input {...hs("name")} />
            </Field>
            <Field label="تعداد ردیف">
              <input {...hs("rows")} inputMode="numeric" />
            </Field>
            <Field label="تعداد ستون">
              <input {...hs("cols")} inputMode="numeric" />
            </Field>
            <Field label="ردیف‌های ویژه خانم‌ها (از آخر)">
              <input {...hs("womenRowsCount")} inputMode="numeric" />
            </Field>
            <Field label="راهروها" hint="هر مورد «بعد از ستون:عرض»، با ویرگول جدا کنید">
              <input {...hs("aisles")} dir="ltr" />
            </Field>
            <Field label="عرض پرده (متر)">
              <input {...hs("screenWidth")} />
            </Field>
            <Field label="ارتفاع پرده (متر)">
              <input {...hs("screenHeight")} />
            </Field>
            <Field label="ارتفاع لبه پایین پرده">
              <input {...hs("screenBottomY")} />
            </Field>
            <Field label="موقعیت z پرده">
              <input {...hs("screenZ")} />
            </Field>
            <Field label="قیمت پایه (تومان)">
              <input {...hs("defaultPriceToman")} inputMode="numeric" />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
