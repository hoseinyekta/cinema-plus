"use client";

import { useMemo, useRef, useState } from "react";
import {
  CAMERA_FOV,
  PITCH_LIMIT,
  YAW_LIMIT,
  baseAngles,
  clamp,
  projectPoint,
  seatCameraPose,
} from "@/lib/camera-math";
import { faNum } from "@/lib/format";
import type { HallDTO, SeatDTO } from "@/lib/types";

const W = 800;
const H = 450;

/**
 * نمای جایگزین بدون WebGL: همان داده‌های صندلی، همان ریاضی دوربین؛
 * پرده به‌صورت ذوزنقه رسم می‌شود و با درگ قابل چرخش است.
 */
export default function HallFallback({ hall, seats, activeId }: { hall: HallDTO; seats: SeatDTO[]; activeId: number | null }) {
  const seat = useMemo(() => seats.find((s) => s.id === activeId) ?? null, [seats, activeId]);
  const [look, setLook] = useState({ yaw: 0, pitch: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);

  const view = useMemo(() => {
    if (!seat) return null;
    const pose = seatCameraPose(seat, hall);
    const base = baseAngles(pose);
    const yaw = base.yaw + look.yaw;
    const pitch = base.pitch + look.pitch;
    const x0 = -hall.screenWidth / 2;
    const x1 = hall.screenWidth / 2;
    const y0 = hall.screenBottomY;
    const y1 = hall.screenBottomY + hall.screenHeight;
    const pts = ([[x0, y1], [x1, y1], [x1, y0], [x0, y0]] as const).map(([x, y]) =>
      projectPoint([x, y, hall.screenZ], pose.position, yaw, pitch, CAMERA_FOV, W, H),
    );
    const rows = seats
      .filter((s) => s.z < seat.z - 0.3)
      .map((s) => {
        const p = projectPoint([s.x, s.y + 0.7, s.z + 0.25], pose.position, yaw, pitch, CAMERA_FOV, W, H);
        return p ? { id: s.id, p, booked: s.status === "BOOKED" } : null;
      })
      .filter((v): v is NonNullable<typeof v> => !!v)
      .sort((a, b) => b.p.depth - a.p.depth);
    const dx = 0 - pose.position[0];
    const dz = hall.screenZ - pose.position[2];
    const dist = Math.hypot(dx, dz);
    return {
      poly: pts.every(Boolean) ? pts.map((p) => `${p!.x.toFixed(1)},${p!.y.toFixed(1)}`).join(" ") : null,
      rows,
      dist: Math.hypot(dx, pose.target[1] - pose.position[1], dz),
      hAngle: (Math.atan2(dx, -dz) * 180) / Math.PI,
      vAngle: (Math.atan2(pose.target[1] - pose.position[1], dist) * 180) / Math.PI,
      horizon: H / 2 + Math.tan(pitch) * (H / 2 / Math.tan((CAMERA_FOV * Math.PI) / 360)),
    };
  }, [seat, seats, hall, look]);

  return (
    <div className="relative h-full w-full bg-neutral-950" data-testid="hall-fallback">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-full w-full touch-none select-none"
        role="img"
        aria-label="نمای تقریبی دید از صندلی انتخاب‌شده (حالت بدون WebGL)"
        onPointerDown={(e) => (drag.current = { x: e.clientX, y: e.clientY })}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const dx = e.clientX - drag.current.x;
          const dy = e.clientY - drag.current.y;
          drag.current = { x: e.clientX, y: e.clientY };
          setLook((l) => ({ yaw: clamp(l.yaw + dx * 0.004, -YAW_LIMIT, YAW_LIMIT), pitch: clamp(l.pitch + dy * 0.004, -PITCH_LIMIT, PITCH_LIMIT) }));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerLeave={() => (drag.current = null)}
      >
        <rect width={W} height={H} fill="#0a0a10" />
        {view && <rect x={0} y={Math.max(0, view.horizon)} width={W} height={H} fill="#16101a" />}
        {view?.poly && <polygon points={view.poly} fill="#e2e8f0" stroke="#fff" strokeWidth={2} opacity={0.95} />}
        {view?.rows.map((r) => {
          const s = Math.max(2, 80 / r.p.depth);
          return <rect key={r.id} x={r.p.x - s * 0.55} y={r.p.y - s} width={s * 1.1} height={s * 1.2} rx={s * 0.25} fill={r.booked ? "#2b2b36" : "#1a1a26"} opacity={0.9} />;
        })}
        {!seat && (
          <text x={W / 2} y={H / 2} textAnchor="middle" fill="#9ca3af" fontSize={22}>
            برای دیدن زاویه دید، یک صندلی انتخاب کنید
          </text>
        )}
      </svg>
      <div className="absolute inset-x-0 top-0 bg-amber-500/15 px-3 py-1.5 text-center text-xs text-amber-200">
        مرورگر شما از WebGL2 پشتیبانی نمی‌کند؛ نمای ساده جایگزین نمایش داده می‌شود. برای چرخش، روی تصویر درگ کنید.
      </div>
      {seat && view && (
        <dl className="absolute bottom-2 right-2 grid grid-cols-2 gap-x-4 gap-y-0.5 rounded-lg bg-black/60 p-2 text-[11px] text-neutral-200">
          <dt>صندلی</dt>
          <dd>{seat.label}</dd>
          <dt>ردیف / ستون</dt>
          <dd>
            {faNum(seat.row)} / {faNum(seat.col)}
          </dd>
          <dt>فاصله تا پرده</dt>
          <dd>{faNum(Math.round(view.dist * 10) / 10)} متر</dd>
          <dt>زاویه افقی</dt>
          <dd>{faNum(Math.round(view.hAngle + (look.yaw * 180) / Math.PI))}°</dd>
          <dt>زاویه عمودی</dt>
          <dd>{faNum(Math.round(view.vAngle - (look.pitch * 180) / Math.PI))}°</dd>
        </dl>
      )}
    </div>
  );
}
