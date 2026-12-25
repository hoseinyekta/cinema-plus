"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageTitle, Pager, Table, Td } from "@/features/admin/ui";
import { inputCls } from "@/components/ui/Field";
import { api } from "@/lib/api-client";
import { formatJalaliDateTime } from "@/lib/format";
import type { Paged } from "@/lib/types";

interface Log {
  id: number;
  actorName: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  createdAt: string;
}

const short = (v: unknown) => (v == null ? "—" : JSON.stringify(v).slice(0, 220));

export default function AuditPage() {
  const [page, setPage] = useState(1);
  const [entity, setEntity] = useState("");
  const list = useQuery({ queryKey: ["audit", page, entity], queryFn: () => api<Paged<Log>>("/admin/audit-logs", { query: { page, size: 20, entity } }) });
  return (
    <div>
      <PageTitle>لاگ تغییرات مدیریتی</PageTitle>
      <select className={`${inputCls} mb-3 max-w-[12rem]`} value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }} aria-label="نوع موجودیت">
        <option value="">همه</option>
        {["movie", "cinema", "hall", "seat", "showtime", "price", "booking", "poster"].map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
      <Table head={["زمان", "کاربر", "عمل", "موجودیت", "قبل", "بعد"]} empty={list.data?.items.length === 0}>
        {list.data?.items.map((l) => (
          <tr key={l.id}>
            <Td className="whitespace-nowrap text-xs">{formatJalaliDateTime(l.createdAt)}</Td>
            <Td>{l.actorName ?? "سیستم"}</Td>
            <Td>{l.action}</Td>
            <Td>
              {l.entity} {l.entityId ? `#${l.entityId}` : ""}
            </Td>
            <Td className="max-w-[16rem] break-all font-mono text-[11px] text-neutral-400" >{short(l.before)}</Td>
            <Td className="max-w-[16rem] break-all font-mono text-[11px] text-neutral-300">{short(l.after)}</Td>
          </tr>
        ))}
      </Table>
      {list.data && <Pager page={page} size={20} total={list.data.total} onPage={setPage} />}
    </div>
  );
}
