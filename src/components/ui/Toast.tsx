"use client";

import { AnimatePresence, motion } from "framer-motion";
import { create } from "zustand";

interface T {
  id: number;
  kind: "success" | "error" | "info";
  text: string;
}
const useToasts = create<{ items: T[]; push: (k: T["kind"], t: string) => void; dismiss: (id: number) => void }>((set) => ({
  items: [],
  push: (kind, text) => {
    const id = Date.now() + Math.random();
    set((s) => ({ items: [...s.items.slice(-3), { id, kind, text }] }));
    setTimeout(() => set((s) => ({ items: s.items.filter((i) => i.id !== id) })), 4500);
  },
  dismiss: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
}));

export const toast = {
  success: (t: string) => useToasts.getState().push("success", t),
  error: (t: string) => useToasts.getState().push("error", t),
  info: (t: string) => useToasts.getState().push("info", t),
};

const color = { success: "border-emerald-500/60 bg-emerald-950", error: "border-rose-500/60 bg-rose-950", info: "border-sky-500/60 bg-sky-950" };

export function ToastHost() {
  const { items, dismiss } = useToasts();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
      <AnimatePresence>
        {items.map((t) => (
          <motion.button
            key={t.id}
            type="button"
            onClick={() => dismiss(t.id)}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`pointer-events-auto max-w-md rounded-xl border px-4 py-3 text-sm shadow-2xl ${color[t.kind]}`}
            role={t.kind === "error" ? "alert" : "status"}
          >
            {t.text}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
