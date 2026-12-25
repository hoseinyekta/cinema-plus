"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { faNum } from "@/lib/format";

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-white/10">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-white/5 text-neutral-300">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2.5 text-right font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">{children}</tbody>
      </table>
      {empty && <p className="p-6 text-center text-neutral-500">موردی یافت نشد.</p>}
    </div>
  );
}

export const Td = ({ children, className = "" }: { children?: ReactNode; className?: string }) => (
  <td className={`px-3 py-2.5 align-middle ${className}`}>{children}</td>
);

export function Pager({ page, total, size, onPage }: { page: number; total: number; size: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  return (
    <div className="mt-3 flex items-center justify-center gap-3">
      <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        قبلی
      </Button>
      <span className="text-sm">
        {faNum(page)} / {faNum(pages)} ({faNum(total)} مورد)
      </span>
      <Button variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        بعدی
      </Button>
    </div>
  );
}

export function PageTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-2xl font-black">{children}</h1>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

/** ورودی عددی که رشته خالی را null می‌کند */
export const numOrNull = (v: string): number | null => (v.trim() === "" ? null : Number(v));
