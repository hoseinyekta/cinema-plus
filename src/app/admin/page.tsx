"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Table, Td, PageTitle } from "@/features/admin/ui";
import { api } from "@/lib/api-client";
import { faNum, formatToman } from "@/lib/format";

interface Summary {
  days: number;
  today: { tickets: number; revenue: number; count: number };
  range: { tickets: number; revenue: number; count: number };
  topMovies: { movieId: number; title: string; tickets: number; revenue: number }[];
  daily: { date: string; tickets: number; revenue: number }[];
}

export default function Dashboard() {
  const [days, setDays] = useState(7);
  const { data, isLoading } = useQuery({ queryKey: ["admin-summary", days], queryFn: () => api<Summary>("/admin/reports/summary", { query: { days } }) });
  const maxRev = Math.max(1, ...(data?.daily.map((d) => d.revenue) ?? [1]));
  return (
    <div>
      <PageTitle
        actions={
          <select className="rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="بازه گزارش">
            {[7, 30, 90].map((d) => (
              <option key={d} value={d}>
                {faNum(d)} روز اخیر
              </option>
            ))}
          </select>
        }
      >
        داشبورد و گزارش فروش
      </PageTitle>
      {isLoading || !data ? (
        <Skeleton className="h-60 w-full" />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="بلیت‌های امروز" value={faNum(data.today.tickets)} />
            <Stat label="درآمد امروز" value={formatToman(data.today.revenue)} />
            <Stat label={`بلیت ${faNum(days)} روز اخیر`} value={faNum(data.range.tickets)} />
            <Stat label={`درآمد ${faNum(days)} روز اخیر`} value={formatToman(data.range.revenue)} />
          </div>
          <Card>
            <h2 className="mb-3 font-bold">فروش روزانه</h2>
            {data.daily.length === 0 ? (
              <p className="text-sm text-neutral-500">فروشی در این بازه ثبت نشده است.</p>
            ) : (
              <div className="flex h-40 items-end gap-1" role="img" aria-label="نمودار درآمد روزانه">
                {data.daily.map((d) => (
                  <div key={d.date} className="group flex flex-1 flex-col items-center justify-end" title={`${d.date}: ${formatToman(d.revenue)} (${d.tickets} بلیت)`}>
                    <div className="w-full rounded-t bg-gradient-to-t from-amber-600 to-amber-300" style={{ height: `${Math.max(4, (d.revenue / maxRev) * 100)}%` }} />
                  </div>
                ))}
              </div>
            )}
          </Card>
          <div>
            <h2 className="mb-2 font-bold">پرفروش‌ترین فیلم‌ها</h2>
            <Table head={["فیلم", "بلیت", "درآمد"]} empty={data.topMovies.length === 0}>
              {data.topMovies.map((m) => (
                <tr key={m.movieId}>
                  <Td>{m.title}</Td>
                  <Td>{faNum(m.tickets)}</Td>
                  <Td>{formatToman(m.revenue)}</Td>
                </tr>
              ))}
            </Table>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <div className="text-xs text-neutral-400">{label}</div>
      <div className="mt-1 text-lg font-black text-amber-300" data-testid="stat">
        {value}
      </div>
    </Card>
  );
}
