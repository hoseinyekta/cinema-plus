"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Field, inputCls } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";
import { PageTitle, Pager, Table, Td } from "@/features/admin/ui";
import { api, errMessage } from "@/lib/api-client";
import { faNum, formatJalaliDateTime, formatToman, STATUS_FA } from "@/lib/format";
import type { Paged } from "@/lib/types";

interface Row {
  id: number;
  trackingCode: string;
  status: string;
  customerName: string;
  customerPhone: string;
  womenCount: number;
  menCount: number;
  totalSeats: number;
  totalAmountToman: number;
  cancelReason: string | null;
  createdAt: string;
  movieTitle: string;
  startsAt: string;
}

export default function AdminBookings() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [cancel, setCancel] = useState<{ id: number; reason: string } | null>(null);
  const list = useQuery({ queryKey: ["admin-bookings", page, q, status], queryFn: () => api<Paged<Row>>("/admin/bookings", { query: { page, size: 15, q, status } }) });
  const doCancel = useMutation({
    mutationFn: (c: { id: number; reason: string }) => api(`/admin/bookings/${c.id}/cancel`, { body: { reason: c.reason } }),
    onSuccess: () => {
      toast.success("رزرو لغو شد (بازپرداخت در وضعیت Stub ثبت شد).");
      setCancel(null);
      qc.invalidateQueries({ queryKey: ["admin-bookings"] });
    },
    onError: (e) => toast.error(errMessage(e)),
  });
  const params = new URLSearchParams({ format: "csv", ...(q ? { q } : {}), ...(status ? { status } : {}) });

  return (
    <div>
      <PageTitle actions={<a href={`/api/v1/admin/bookings/export?${params}`} className="rounded-xl bg-neutral-800 px-4 py-2.5 text-sm hover:bg-neutral-700" data-testid="export-csv">دریافت CSV</a>}>مدیریت رزروها</PageTitle>
      <div className="mb-3 flex flex-wrap gap-2">
        <input className={`${inputCls} max-w-xs`} placeholder="کد رهگیری، نام یا موبایل…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="جستجو" />
        <select className={`${inputCls} max-w-[11rem]`} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="وضعیت">
          <option value="">همه وضعیت‌ها</option>
          {Object.entries(STATUS_FA).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <Table head={["کد", "فیلم", "مشتری", "خانم/آقا", "مبلغ", "وضعیت", "ثبت", "عملیات"]} empty={list.data?.items.length === 0}>
        {list.data?.items.map((b) => (
          <tr key={b.id}>
            <Td className="font-mono" >{b.trackingCode}</Td>
            <Td>
              <div>{b.movieTitle}</div>
              <div className="text-xs text-neutral-500">{formatJalaliDateTime(b.startsAt)}</div>
            </Td>
            <Td>
              <div>{b.customerName}</div>
              <div className="text-xs text-neutral-500" dir="ltr">{b.customerPhone}</div>
            </Td>
            <Td>
              {faNum(b.womenCount)} / {faNum(b.menCount)}
            </Td>
            <Td>{formatToman(b.totalAmountToman)}</Td>
            <Td>
              {STATUS_FA[b.status]}
              {b.cancelReason && <div className="text-xs text-rose-300">{b.cancelReason}</div>}
            </Td>
            <Td className="text-xs">{formatJalaliDateTime(b.createdAt)}</Td>
            <Td>
              {b.status !== "CANCELLED" && (
                <Button variant="danger" className="!px-3 !py-1.5" onClick={() => setCancel({ id: b.id, reason: "" })}>
                  لغو
                </Button>
              )}
            </Td>
          </tr>
        ))}
      </Table>
      {list.data && <Pager page={page} size={15} total={list.data.total} onPage={setPage} />}
      <Modal
        open={!!cancel}
        onClose={() => setCancel(null)}
        title="لغو رزرو"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancel(null)}>
              انصراف
            </Button>
            <Button variant="danger" onClick={() => cancel && doCancel.mutate(cancel)} loading={doCancel.isPending} disabled={!cancel || cancel.reason.trim().length < 3}>
              لغو رزرو
            </Button>
          </>
        }
      >
        <Field label="دلیل لغو (الزامی)">
          <input className={inputCls} value={cancel?.reason ?? ""} onChange={(e) => cancel && setCancel({ ...cancel, reason: e.target.value })} data-testid="cancel-reason" />
        </Field>
        <p className="mt-2 text-xs text-neutral-400">صندلی‌ها آزاد می‌شوند و در صورت پرداخت‌شده بودن، بازپرداخت به‌صورت Stub علامت‌گذاری می‌شود.</p>
      </Modal>
    </div>
  );
}
