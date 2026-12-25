"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, inputCls } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { PageTitle, Pager, Table, Td } from "@/features/admin/ui";
import { api, errMessage } from "@/lib/api-client";
import { faNum, formatJalaliDay, formatTime } from "@/lib/format";
import type { MovieDTO, Paged } from "@/lib/types";

interface ST {
  id: number;
  startsAt: string;
  endsAt: string;
  status: string;
  movieTitle: string;
  hallId: number;
  hallName: string;
  cinemaName: string;
  booked: number;
}
interface HallRow {
  id: number;
  name: string;
  cinemaName: string;
}

/** ورودی datetime-local به وقت تهران تفسیر می‌شود */
function tehranLocalToIso(v: string): string {
  const [d, t] = v.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm] = t.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, day, hh, mm) - 210 * 60_000).toISOString();
}

export default function AdminShowtimes() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [f, setF] = useState({ movieId: "", hallId: "", startsAt: "" });
  const list = useQuery({ queryKey: ["admin-showtimes", page], queryFn: () => api<Paged<ST>>("/admin/showtimes", { query: { page, size: 15 } }) });
  const movies = useQuery({ queryKey: ["admin-movies-all"], queryFn: () => api<Paged<MovieDTO>>("/admin/movies", { query: { size: 100 } }) });
  const halls = useQuery({ queryKey: ["admin-halls"], queryFn: () => api<Paged<HallRow>>("/admin/halls") });

  const create = useMutation({
    mutationFn: () => api("/admin/showtimes", { body: { movieId: Number(f.movieId), hallId: Number(f.hallId), startsAt: tehranLocalToIso(f.startsAt) } }),
    onSuccess: () => {
      toast.success("سانس ثبت شد.");
      qc.invalidateQueries({ queryKey: ["admin-showtimes"] });
    },
    onError: (e) => toast.error(errMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: number) => api(`/admin/showtimes/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("سانس حذف شد.");
      qc.invalidateQueries({ queryKey: ["admin-showtimes"] });
    },
    onError: (e) => toast.error(errMessage(e)),
  });

  return (
    <div className="space-y-5">
      <PageTitle>مدیریت سانس‌ها</PageTitle>
      <Card className="grid items-end gap-3 sm:grid-cols-4">
        <Field label="فیلم">
          <select className={inputCls} value={f.movieId} onChange={(e) => setF({ ...f, movieId: e.target.value })} data-testid="st-movie">
            <option value="">انتخاب…</option>
            {movies.data?.items.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="سالن">
          <select className={inputCls} value={f.hallId} onChange={(e) => setF({ ...f, hallId: e.target.value })} data-testid="st-hall">
            <option value="">انتخاب…</option>
            {halls.data?.items.map((h) => (
              <option key={h.id} value={h.id}>
                {h.cinemaName} - {h.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="شروع (وقت تهران)" hint="۱۵ دقیقه پاک‌سازی بین سانس‌ها لحاظ می‌شود">
          <input type="datetime-local" className={inputCls} value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} data-testid="st-start" />
        </Field>
        <Button onClick={() => create.mutate()} loading={create.isPending} disabled={!f.movieId || !f.hallId || !f.startsAt} data-testid="st-create">
          ثبت سانس
        </Button>
      </Card>
      <Table head={["فیلم", "سالن", "روز", "ساعت", "رزرو", "عملیات"]} empty={list.data?.items.length === 0}>
        {list.data?.items.map((s) => (
          <tr key={s.id}>
            <Td className="font-bold">{s.movieTitle}</Td>
            <Td>
              {s.cinemaName} - {s.hallName}
            </Td>
            <Td>{formatJalaliDay(s.startsAt)}</Td>
            <Td>
              {formatTime(s.startsAt)} تا {formatTime(s.endsAt)}
            </Td>
            <Td>{faNum(s.booked)} صندلی</Td>
            <Td>
              <Button variant="danger" className="!px-3 !py-1.5" onClick={() => confirm("سانس حذف شود؟") && del.mutate(s.id)}>
                حذف
              </Button>
            </Td>
          </tr>
        ))}
      </Table>
      {list.data && <Pager page={page} size={15} total={list.data.total} onPage={setPage} />}
    </div>
  );
}
