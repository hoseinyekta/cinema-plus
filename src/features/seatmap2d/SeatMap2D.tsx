"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HallDTO, SeatDTO } from "@/lib/types";
import { SEAT_COLORS, SEAT_STATUS_FA, SEAT_TYPE_FA, seatColor } from "@/lib/seat-colors";
import { faNum, formatToman } from "@/lib/format";

const S = 36; // پیکسل بر متر
const PAD_L = 34;
const PAD_T = 56;

export interface SeatMap2DProps {
  hall: HallDTO;
  seats: SeatDTO[];
  selectedIds: number[];
  activeId: number | null;
  hoverId: number | null;
  onSeatClick: (id: number) => void;
  onSeatHover: (id: number | null) => void;
  showPrice?: boolean;
}

export function SeatLegend({ className = "" }: { className?: string }) {
  const items: [string, string][] = [
    [SEAT_COLORS.free, "آزاد (عادی)"],
    [SEAT_COLORS.pink, "ویژه خانم‌ها"],
    [SEAT_COLORS.selected, "انتخاب شما"],
    [SEAT_COLORS.held, "در حال رزرو"],
    [SEAT_COLORS.booked, "رزروشده"],
    [SEAT_COLORS.disabled, "غیرفعال"],
  ];
  return (
    <ul className={`flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-300 ${className}`} aria-label="راهنمای رنگ صندلی‌ها">
      {items.map(([c, t]) => (
        <li key={t} className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded-[4px]" style={{ background: c }} />
          {t}
        </li>
      ))}
    </ul>
  );
}

export default function SeatMap2D({ hall, seats, selectedIds, activeId, hoverId, onSeatClick, onSeatHover, showPrice = true }: SeatMap2DProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ k: 1, tx: 0, ty: 0 });
  const [tip, setTip] = useState<{ seat: SeatDTO; x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null);
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);

  const geo = useMemo(() => {
    const xs = seats.map((s) => s.x);
    const zs = seats.map((s) => s.z);
    const minX = Math.min(...xs, -hall.screenWidth / 2) - 0.6;
    const maxX = Math.max(...xs, hall.screenWidth / 2) + 0.6;
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    return {
      minX,
      minZ,
      width: (maxX - minX) * S + PAD_L + 10,
      height: (maxZ - minZ) * S + PAD_T + 36,
    };
  }, [seats, hall.screenWidth]);

  const px = (x: number) => (x - geo.minX) * S + PAD_L;
  const py = (z: number) => (z - geo.minZ) * S + PAD_T;
  const sw = hall.seatWidth * S;
  const sh = Math.min(hall.rowPitchZ * S * 0.78, 28);

  const rowLabels = useMemo(() => {
    const m = new Map<number, { label: string; z: number; x: number }>();
    for (const s of seats) {
      const cur = m.get(s.row);
      if (!cur || s.x < cur.x) m.set(s.row, { label: s.rowLabel, z: s.z, x: s.x });
    }
    return Array.from(m.values());
  }, [seats]);

  // Ctrl + چرخ ماوس برای زوم (بدون مزاحمت برای اسکرول عادی صفحه)
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setView((v) => ({ ...v, k: Math.min(4, Math.max(0.6, v.k * (e.deltaY < 0 ? 1.1 : 0.9))) }));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) > 5) d.moved = true;
    if (d.moved && view.k > 1) setView((v) => ({ ...v, tx: d.tx + dx, ty: d.ty + dy }));
  };
  const onPointerUp = () => {
    setTimeout(() => (drag.current = null), 0);
  };

  const showTip = useCallback((seat: SeatDTO, e: { clientX: number; clientY: number }) => {
    const r = wrapRef.current?.getBoundingClientRect();
    if (!r) return;
    setTip({ seat, x: e.clientX - r.left, y: e.clientY - r.top });
  }, []);

  const bySeatPos = useMemo(() => {
    const m = new Map<string, SeatDTO>();
    for (const s of seats) m.set(`${s.row}:${s.col}`, s);
    return m;
  }, [seats]);

  function onKey(e: React.KeyboardEvent, s: SeatDTO) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSeatClick(s.id);
      return;
    }
    const d: Record<string, [number, number]> = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    const mv = d[e.key];
    if (!mv) return;
    e.preventDefault();
    let r = s.row + mv[0];
    let c = s.col + mv[1];
    for (let i = 0; i < 40; i++) {
      const n = bySeatPos.get(`${r}:${c}`);
      if (n) {
        svgRef.current?.querySelector<SVGGElement>(`[data-seat="${n.id}"]`)?.focus();
        onSeatHover(n.id);
        return;
      }
      r += mv[0];
      c += mv[1];
    }
  }

  const zoom = (f: number) => setView((v) => ({ ...v, k: Math.min(4, Math.max(0.6, v.k * f)) }));

  return (
    <div ref={wrapRef} className="relative" data-testid="seatmap2d">
      <div className="absolute left-2 top-2 z-10 flex gap-1 no-print">
        <button type="button" aria-label="بزرگ‌نمایی" onClick={() => zoom(1.25)} className="h-8 w-8 rounded-lg bg-neutral-800 hover:bg-neutral-700">
          +
        </button>
        <button type="button" aria-label="کوچک‌نمایی" onClick={() => zoom(0.8)} className="h-8 w-8 rounded-lg bg-neutral-800 hover:bg-neutral-700">
          −
        </button>
        <button type="button" aria-label="بازنشانی نما" onClick={() => setView({ k: 1, tx: 0, ty: 0 })} className="h-8 rounded-lg bg-neutral-800 px-2 text-xs hover:bg-neutral-700">
          ۱:۱
        </button>
      </div>
      <div className="overflow-hidden rounded-xl bg-neutral-950/60">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${geo.width} ${geo.height}`}
          className="block h-auto w-full touch-pan-y select-none"
          role="group"
          aria-label={`نقشه صندلی‌های ${hall.name}. با کلیدهای جهت‌نما بین صندلی‌ها حرکت و با Enter انتخاب کنید`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={() => {
            onPointerUp();
            setTip(null);
            onSeatHover(null);
          }}
        >
          <g transform={`translate(${view.tx} ${view.ty}) scale(${view.k})`} style={{ transformOrigin: "center", transformBox: "fill-box" }}>
            {/* پرده */}
            <path
              d={`M ${px(-hall.screenWidth / 2)} 34 Q ${px(0)} 14 ${px(hall.screenWidth / 2)} 34 L ${px(hall.screenWidth / 2)} 40 Q ${px(0)} 20 ${px(-hall.screenWidth / 2)} 40 Z`}
              fill="#e5e7eb"
              opacity={0.85}
            />
            <text x={px(0)} y={14} textAnchor="middle" fontSize={11} fill="#9ca3af">
              پرده
            </text>
            {rowLabels.map((r) => (
              <text key={r.label} x={8} y={py(r.z) + sh / 2 + 3} fontSize={10} fill="#9ca3af">
                {r.label}
              </text>
            ))}
            {seats.map((s) => {
              const isSel = selected.has(s.id);
              const fill = seatColor(s, isSel);
              const unavailable = s.status === "BOOKED" || s.status === "HELD" || s.status === "DISABLED";
              const isActive = activeId === s.id;
              const isHover = hoverId === s.id;
              const x = px(s.x) - sw / 2;
              const y = py(s.z);
              return (
                <g
                  key={s.id}
                  data-seat={s.id}
                  role="button"
                  tabIndex={unavailable ? -1 : 0}
                  aria-label={`ردیف ${s.rowLabel} صندلی ${faNum(s.number)} ${SEAT_TYPE_FA[s.type]} ${SEAT_STATUS_FA[s.status]}${isSel ? " انتخاب‌شده" : ""}`}
                  aria-pressed={isSel}
                  aria-disabled={unavailable}
                  className="seat-focus cursor-pointer"
                  onClick={() => {
                    if (drag.current?.moved) return;
                    onSeatClick(s.id);
                  }}
                  onKeyDown={(e) => onKey(e, s)}
                  onMouseEnter={(e) => {
                    onSeatHover(s.id);
                    showTip(s, e);
                  }}
                  onMouseMove={(e) => showTip(s, e)}
                  onMouseLeave={() => {
                    onSeatHover(null);
                    setTip(null);
                  }}
                  onFocus={() => onSeatHover(s.id)}
                  onBlur={() => onSeatHover(null)}
                >
                  <rect x={x - 2} y={y - 2} width={sw + 4} height={sh + 4} fill="transparent" />
                  <rect
                    className="seat-body"
                    x={x}
                    y={y}
                    width={sw}
                    height={sh}
                    rx={5}
                    fill={fill}
                    opacity={s.status === "DISABLED" ? 0.55 : unavailable ? 0.75 : 1}
                    stroke={isActive ? "#ffffff" : isHover ? "#fde68a" : "transparent"}
                    strokeWidth={isActive ? 3 : 2}
                  />
                  <rect x={x + 2} y={y + sh - 5} width={sw - 4} height={3} rx={1.5} fill="#000" opacity={0.25} />
                  {s.status === "DISABLED" && (
                    <path d={`M ${x + 5} ${y + 5} L ${x + sw - 5} ${y + sh - 5} M ${x + sw - 5} ${y + 5} L ${x + 5} ${y + sh - 5}`} stroke="#fca5a5" strokeWidth={1.5} />
                  )}
                  {isSel && (
                    <text x={x + sw / 2} y={y + sh / 2 + 4} textAnchor="middle" fontSize={10} fontWeight={700} fill="#052e16">
                      ✓
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>
      {tip && (
        <div
          className="pointer-events-none absolute z-20 rounded-lg border border-neutral-700 bg-neutral-900/95 px-3 py-2 text-xs shadow-xl"
          style={{ left: Math.min(tip.x + 12, (wrapRef.current?.clientWidth ?? 300) - 160), top: tip.y + 14 }}
          role="tooltip"
        >
          <div className="font-bold text-amber-300">
            ردیف {tip.seat.rowLabel} - صندلی {faNum(tip.seat.number)}
          </div>
          <div>{SEAT_TYPE_FA[tip.seat.type]}</div>
          <div className="text-neutral-400">{SEAT_STATUS_FA[tip.seat.status]}</div>
          {showPrice && tip.seat.price > 0 && <div className="mt-0.5 text-emerald-300">{formatToman(tip.seat.price)}</div>}
        </div>
      )}
    </div>
  );
}
