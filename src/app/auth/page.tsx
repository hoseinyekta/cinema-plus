"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, inputCls } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, errMessage } from "@/lib/api-client";

type Mode = "login" | "register" | "forgot" | "reset";

function AuthForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const sp = useSearchParams();
  const rawNext = sp.get("next") ?? "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const [mode, setMode] = useState<Mode>("login");
  const [f, setF] = useState({ name: "", phone: "", email: "", password: "", token: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (mode === "login" || mode === "register") {
        await api(mode === "login" ? "/auth/login" : "/auth/register", {
          body: mode === "login" ? { phone: f.phone, password: f.password } : { name: f.name, phone: f.phone, email: f.email, password: f.password },
        });
        await qc.invalidateQueries({ queryKey: ["me"] });
        toast.success(mode === "login" ? "خوش آمدید!" : "ثبت‌نام با موفقیت انجام شد.");
        router.push(next);
      } else if (mode === "forgot") {
        const r = await api<{ devToken?: string; message: string }>("/auth/forgot-password", { body: { phone: f.phone } });
        toast.info(r.message);
        if (r.devToken) setF({ ...f, token: r.devToken });
        setMode("reset");
      } else {
        await api("/auth/reset-password", { body: { token: f.token, password: f.password } });
        toast.success("رمز عبور تغییر کرد. وارد شوید.");
        setF({ ...f, password: "", token: "" });
        setMode("login");
      }
    } catch (e2) {
      setErr(errMessage(e2));
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Mode, string> = { login: "ورود به حساب", register: "ایجاد حساب کاربری", forgot: "فراموشی رمز عبور", reset: "تعیین رمز جدید" };

  return (
    <Card className="mx-auto mt-6 max-w-md">
      <h1 className="mb-4 text-xl font-black">{titles[mode]}</h1>
      <form onSubmit={submit} className="space-y-3" noValidate>
        {mode === "register" && (
          <Field label="نام و نام خانوادگی">
            <input className={inputCls} value={f.name} onChange={set("name")} autoComplete="name" data-testid="auth-name" />
          </Field>
        )}
        {mode !== "reset" && (
          <Field label="شماره موبایل" hint="مثال: ۰۹۱۲۰۰۰۰۰۰۱">
            <input className={inputCls} dir="ltr" inputMode="numeric" value={f.phone} onChange={set("phone")} autoComplete="username" data-testid="auth-phone" />
          </Field>
        )}
        {mode === "register" && (
          <Field label="ایمیل (اختیاری)">
            <input className={inputCls} dir="ltr" value={f.email} onChange={set("email")} autoComplete="email" />
          </Field>
        )}
        {mode === "reset" && (
          <Field label="کد بازیابی">
            <input className={inputCls} dir="ltr" value={f.token} onChange={set("token")} />
          </Field>
        )}
        {mode !== "forgot" && (
          <Field label={mode === "reset" ? "رمز عبور جدید" : "رمز عبور"} hint={mode !== "login" ? "حداقل ۸ نویسه" : undefined}>
            <input className={inputCls} type="password" dir="ltr" value={f.password} onChange={set("password")} autoComplete={mode === "login" ? "current-password" : "new-password"} data-testid="auth-password" />
          </Field>
        )}
        {err && (
          <p className="rounded-lg bg-rose-950 px-3 py-2 text-sm text-rose-300" role="alert" data-testid="auth-error">
            {err}
          </p>
        )}
        <Button type="submit" loading={busy} className="w-full" data-testid="auth-submit">
          {mode === "login" ? "ورود" : mode === "register" ? "ثبت‌نام" : mode === "forgot" ? "ارسال کد بازیابی" : "تغییر رمز"}
        </Button>
      </form>
      <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm text-neutral-400">
        {mode === "login" ? (
          <>
            <button className="underline" onClick={() => setMode("register")}>
              حساب ندارید؟ ثبت‌نام
            </button>
            <button className="underline" onClick={() => setMode("forgot")}>
              فراموشی رمز
            </button>
          </>
        ) : (
          <button className="underline" onClick={() => setMode("login")}>
            بازگشت به ورود
          </button>
        )}
      </div>
    </Card>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={null}>
      <AuthForm />
    </Suspense>
  );
}
