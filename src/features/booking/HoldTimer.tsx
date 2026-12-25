"use client";

import { useEffect, useRef, useState } from "react";
import { faNum } from "@/lib/format";

export function HoldTimer({ expiresAt, serverTime, onExpire }: { expiresAt: string; serverTime?: string; onExpire?: () => void }) {
  const skew = useRef(serverTime ? Date.parse(serverTime) - Date.now() : 0);
  const [left, setLeft] = useState(() => Math.max(0, Date.parse(expiresAt) - (Date.now() + skew.current)));
  const fired = useRef(false);

  useEffect(() => {
    if (serverTime) skew.current = Date.parse(serverTime) - Date.now();
  }, [serverTime]);

  useEffect(() => {
    fired.current = false;
    const tick = () => {
      const l = Math.max(0, Date.parse(expiresAt) - (Date.now() + skew.current));
      setLeft(l);
      if (l === 0 && !fired.current) {
        fired.current = true;
        onExpire?.();
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAt]);

  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  const low = left < 60_000;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-sm font-bold ${low ? "bg-rose-600/30 text-rose-200" : "bg-amber-400/15 text-amber-300"}`}
      role="timer"
      aria-label="زمان باقی‌مانده نگهداری صندلی‌ها"
      data-testid="hold-timer"
    >
      ⏱ {faNum(m).padStart(2, "۰")}:{faNum(s).padStart(2, "۰")}
    </span>
  );
}
