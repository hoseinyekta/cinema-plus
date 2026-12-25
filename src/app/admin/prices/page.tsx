"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Field, inputCls } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";
import { PageTitle, Pager, Table, Td, numOrNull } from "@/features/admin/ui";
import { api, errMessage } from "@/lib/api-client";
import { faNum, formatToman } from "@/lib/format";
import type { Paged } from "@/lib/types";

interface Price {
  id: number;
  hallId: number;
  hallName: string;
  cinemaName: string;
  seatType: string;
  rowFrom: number | null;
  rowTo: number | null;
  timeRule: string;
  amountToman: number;
  priority: number;
}
interface Form {
  id?: number;
  hallId: string;
  seatType: string;
  rowFrom: string;
  rowTo: string;
  timeRule: string;
  amountToman: string;
  priority: string;
}
const TYPE_FA: Record<string, string> = { NORMAL: "عادی", WOMEN: "ویژه خانم‌ها", VIP: "VIP" };
const RULE_FA: Record<string, string> = { ANY: "همیشه", WEEKEND: "آخر هفته (پنجشنبه/جمعه)", PEAK: "ساعت اوج (از ۱۸)" };

export default function AdminPrices() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<Form | null>(null);
  const list = useQuery({ queryKey: ["admin-prices", page], queryFn: () => api<Paged<Price>>("/admin/prices", { query: { page, size: 15 } }) });
  const halls = useQuery({ queryKey: ["admin-halls"], queryFn: () => api<Paged<{ id: number; name: string; cinemaName: string }>>("/admin/halls") });

  const save = useMutation({
    mutationFn: (f: Form) => {
      const body = {
        hallId: Number(f.hallId),
        seatType: f.seatType,
        rowFrom: numOrNull(f.rowFrom),
        rowTo: numOrNull(f.rowTo),
        timeRule: f.timeRule,
        amountToman: Number(f.amountToman),
        priority: Number(f.priority),
      };
      return f.id ? api(`/admin/prices/${f.id}`, { method: "PATCH", body }) : api("/admin/prices", { body });
    },
    onSuccess: () => {
      toast.success("قانون قیمت ذخیره شد.");
      setForm(null);
      qc.invalidateQueries({ queryKey: ["admin-prices"] });
    },
    onError: (e) => toast.error(errMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: number) => api(`/admin/prices/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-prices"] }),
    onError: (e) => toast.error(errMessage(e)),
  });

  const sf = (k: keyof Form) => ({
    className: inputCls,
    value: (form?.[k] as string) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => form && setForm({ ...form, [k]: e.target.value }),
  });

  return (
    <div>
      <PageTitle actions={<Button onClick={() => setForm({ hallId: String(halls.data?.items[0]?.id ?? ""), seatType: "NORMAL", rowFrom: "", rowTo: "", timeRule: "ANY", amountToman: "150000", priority: "0" })}>افزودن قانون قیمت</Button>}>
        قوانین قیمت‌گذاری
      </PageTitle>
      <p className="mb-3 text-sm text-neutral-400">قانون با اولویت بالاتر، سپس قانون زمانی، سپس بازه ردیف باریک‌تر برنده است.</p>
      <Table head={["سالن", "نوع صندلی", "بازه ردیف", "زمان", "مبلغ", "اولویت", "عملیات"]} empty={list.data?.items.length === 0}>
        {list.data?.items.map((p) => (
          <tr key={p.id}>
            <Td>
              {p.cinemaName} - {p.hallName}
            </Td>
            <Td>{TYPE_FA[p.seatType] ?? p.seatType}</Td>
            <Td>{p.rowFrom == null && p.rowTo == null ? "همه" : `${p.rowFrom ? faNum(p.rowFrom) : "۱"} تا ${p.rowTo ? faNum(p.rowTo) : "آخر"}`}</Td>
            <Td>{RULE_FA[p.timeRule]}</Td>
            <Td>{formatToman(p.amountToman)}</Td>
            <Td>{faNum(p.priority)}</Td>
            <Td>
              <div className="flex gap-1">
                <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setForm({ id: p.id, hallId: String(p.hallId), seatType: p.seatType, rowFrom: p.rowFrom?.toString() ?? "", rowTo: p.rowTo?.toString() ?? "", timeRule: p.timeRule, amountToman: String(p.amountToman), priority: String(p.priority) })}>
                  ویرایش
                </Button>
                <Button variant="danger" className="!px-3 !py-1.5" onClick={() => confirm("قانون حذف شود؟") && del.mutate(p.id)}>
                  حذف
                </Button>
              </div>
            </Td>
          </tr>
        ))}
      </Table>
      {list.data && <Pager page={page} size={15} total={list.data.total} onPage={setPage} />}
      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "ویرایش قانون قیمت" : "افزودن قانون قیمت"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setForm(null)}>
              انصراف
            </Button>
            <Button onClick={() => form && save.mutate(form)} loading={save.isPending}>
              ذخیره
            </Button>
          </>
        }
      >
        {form && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="سالن">
              <select {...sf("hallId")}>
                {halls.data?.items.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.cinemaName} - {h.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="نوع صندلی">
              <select {...sf("seatType")}>
                <option value="NORMAL">عادی</option>
                <option value="WOMEN">ویژه خانم‌ها</option>
                <option value="VIP">VIP</option>
              </select>
            </Field>
            <Field label="از ردیف" hint="خالی = از اول">
              <input {...sf("rowFrom")} inputMode="numeric" />
            </Field>
            <Field label="تا ردیف" hint="خالی = تا آخر">
              <input {...sf("rowTo")} inputMode="numeric" />
            </Field>
            <Field label="قانون زمانی">
              <select {...sf("timeRule")}>
                <option value="ANY">همیشه</option>
                <option value="WEEKEND">آخر هفته</option>
                <option value="PEAK">ساعت اوج</option>
              </select>
            </Field>
            <Field label="اولویت">
              <input {...sf("priority")} inputMode="numeric" />
            </Field>
            <Field label="مبلغ (تومان)">
              <input {...sf("amountToman")} inputMode="numeric" />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
