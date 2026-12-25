"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Field, inputCls } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";
import { PageTitle, Pager, Table, Td } from "@/features/admin/ui";
import { api, errMessage } from "@/lib/api-client";
import { faNum } from "@/lib/format";
import type { MovieDTO, Paged } from "@/lib/types";

interface Form {
  id?: number;
  title: string;
  synopsis: string;
  durationMin: string;
  ageRating: string;
  releaseStatus: "now" | "upcoming";
  releaseDate: string;
  genres: string;
  cast: string;
  posterPath: string | null;
}
const blank: Form = { title: "", synopsis: "", durationMin: "100", ageRating: "همه سنین", releaseStatus: "now", releaseDate: "", genres: "", cast: "", posterPath: null };

export default function AdminMovies() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [uploading, setUploading] = useState(false);
  const list = useQuery({ queryKey: ["admin-movies", page, q], queryFn: () => api<Paged<MovieDTO>>("/admin/movies", { query: { page, size: 10, q } }) });

  const save = useMutation({
    mutationFn: (f: Form) => {
      const body = {
        title: f.title,
        synopsis: f.synopsis,
        durationMin: Number(f.durationMin),
        ageRating: f.ageRating,
        releaseStatus: f.releaseStatus,
        releaseDate: f.releaseDate ? new Date(`${f.releaseDate}T12:00:00+03:30`).toISOString() : null,
        genres: f.genres.split(/[،,]/).map((s) => s.trim()).filter(Boolean),
        cast: f.cast.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
          const [name, role] = l.split("-").map((s) => s.trim());
          return { name, role: role || "بازیگر" };
        }),
        posterPath: f.posterPath,
      };
      return f.id ? api(`/admin/movies/${f.id}`, { method: "PATCH", body }) : api("/admin/movies", { body });
    },
    onSuccess: () => {
      toast.success("فیلم ذخیره شد.");
      setForm(null);
      qc.invalidateQueries({ queryKey: ["admin-movies"] });
    },
    onError: (e) => toast.error(errMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: number) => api(`/admin/movies/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("فیلم حذف شد (Soft Delete).");
      qc.invalidateQueries({ queryKey: ["admin-movies"] });
    },
    onError: (e) => toast.error(errMessage(e)),
  });

  async function upload(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/admin/upload", { method: "POST", body: fd, credentials: "same-origin" });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error?.message ?? "خطا در آپلود");
      setForm((f) => (f ? { ...f, posterPath: j.path } : f));
      toast.success("پوستر آپلود شد.");
    } catch (e) {
      toast.error(errMessage(e));
    } finally {
      setUploading(false);
    }
  }

  const edit = (m: MovieDTO) =>
    setForm({
      id: m.id,
      title: m.title,
      synopsis: m.synopsis,
      durationMin: String(m.durationMin),
      ageRating: m.ageRating,
      releaseStatus: m.releaseStatus,
      releaseDate: m.releaseDate ? m.releaseDate.slice(0, 10) : "",
      genres: m.genres.join("، "),
      cast: m.cast.map((c) => `${c.name} - ${c.role}`).join("\n"),
      posterPath: m.posterPath,
    });

  return (
    <div>
      <PageTitle actions={<Button onClick={() => setForm(blank)} data-testid="add-movie">افزودن فیلم</Button>}>مدیریت فیلم‌ها</PageTitle>
      <input className={`${inputCls} mb-3 max-w-xs`} placeholder="جستجو…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="جستجوی فیلم" />
      <Table head={["عنوان", "مدت", "ژانر", "وضعیت", "عملیات"]} empty={list.data?.items.length === 0}>
        {list.data?.items.map((m) => (
          <tr key={m.id}>
            <Td className="font-bold">{m.title}</Td>
            <Td>{faNum(m.durationMin)} دقیقه</Td>
            <Td>{m.genres.join("، ")}</Td>
            <Td>{m.releaseStatus === "now" ? "در حال اکران" : "به‌زودی"}</Td>
            <Td>
              <div className="flex gap-1">
                <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => edit(m)}>
                  ویرایش
                </Button>
                <Button variant="danger" className="!px-3 !py-1.5" onClick={() => confirm(`فیلم «${m.title}» حذف شود؟`) && del.mutate(m.id)}>
                  حذف
                </Button>
              </div>
            </Td>
          </tr>
        ))}
      </Table>
      {list.data && <Pager page={page} size={10} total={list.data.total} onPage={setPage} />}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "ویرایش فیلم" : "افزودن فیلم"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setForm(null)}>
              انصراف
            </Button>
            <Button onClick={() => form && save.mutate(form)} loading={save.isPending} data-testid="save-movie">
              ذخیره
            </Button>
          </>
        }
      >
        {form && (
          <div className="space-y-3">
            <Field label="عنوان">
              <input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid="movie-title" />
            </Field>
            <Field label="خلاصه داستان">
              <textarea className={inputCls} rows={3} value={form.synopsis} onChange={(e) => setForm({ ...form, synopsis: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="مدت (دقیقه)">
                <input className={inputCls} inputMode="numeric" value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: e.target.value })} />
              </Field>
              <Field label="رده سنی">
                <input className={inputCls} value={form.ageRating} onChange={(e) => setForm({ ...form, ageRating: e.target.value })} />
              </Field>
              <Field label="وضعیت اکران">
                <select className={inputCls} value={form.releaseStatus} onChange={(e) => setForm({ ...form, releaseStatus: e.target.value as "now" | "upcoming" })}>
                  <option value="now">در حال اکران</option>
                  <option value="upcoming">به‌زودی</option>
                </select>
              </Field>
              <Field label="تاریخ اکران (میلادی)">
                <input type="date" className={inputCls} value={form.releaseDate} onChange={(e) => setForm({ ...form, releaseDate: e.target.value })} />
              </Field>
            </div>
            <Field label="ژانرها" hint="با ویرگول فارسی یا انگلیسی جدا کنید">
              <input className={inputCls} value={form.genres} onChange={(e) => setForm({ ...form, genres: e.target.value })} />
            </Field>
            <Field label="بازیگران" hint="هر خط: نام - نقش">
              <textarea className={inputCls} rows={3} value={form.cast} onChange={(e) => setForm({ ...form, cast: e.target.value })} />
            </Field>
            <Field label="پوستر (JPG/PNG/WebP، حداکثر ۲ مگابایت)">
              <input type="file" accept="image/jpeg,image/png,image/webp" className={inputCls} disabled={uploading} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            </Field>
            {form.posterPath && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.posterPath} alt="پیش‌نمایش پوستر" className="h-32 rounded-lg" />
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
