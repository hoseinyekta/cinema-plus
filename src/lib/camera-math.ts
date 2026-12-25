export type Vec3 = [number, number, number];

export const EYE_HEIGHT = 1.15;
export const SEAT_BACK_OFFSET = 0.2;
export const CAMERA_FOV = 65;
export const YAW_LIMIT = (60 * Math.PI) / 180;
export const PITCH_LIMIT = (25 * Math.PI) / 180;

interface ScreenInfo {
  screenBottomY: number;
  screenHeight: number;
  screenZ: number;
}

export function screenCenter(h: ScreenInfo): Vec3 {
  return [0, h.screenBottomY + h.screenHeight / 2, h.screenZ];
}

/** موقعیت و هدف نگاه دوربین اول‌شخص برای یک صندلی (بند ۶.۲) */
export function seatCameraPose(seat: { x: number; y: number; z: number }, hall: ScreenInfo, eyeHeight = EYE_HEIGHT) {
  const h = Math.min(1.2, Math.max(1.1, eyeHeight));
  return {
    position: [seat.x, seat.y + h, seat.z + SEAT_BACK_OFFSET] as Vec3,
    target: screenCenter(hall),
  };
}

/** نمای کلی سالن از انتهای آن */
export function overviewPose(hall: ScreenInfo & { floorSlope: number }, lastRowZ: number) {
  const z = lastRowZ + 1.2;
  return {
    position: [0, hall.floorSlope * z + 3.6, z] as Vec3,
    target: [0, hall.screenBottomY + hall.screenHeight * 0.35, hall.screenZ] as Vec3,
  };
}

export function baseAngles(pose: { position: Vec3; target: Vec3 }) {
  const dx = pose.target[0] - pose.position[0];
  const dy = pose.target[1] - pose.position[1];
  const dz = pose.target[2] - pose.position[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.asin(dy / len) };
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function clampLook(yawOff: number, pitchOff: number) {
  return { yaw: clamp(yawOff, -YAW_LIMIT, YAW_LIMIT), pitch: clamp(pitchOff, -PITCH_LIMIT, PITCH_LIMIT) };
}

/** بردار جهت نگاه برای دوربین با ترتیب اویلر YXZ */
export function lookDirection(yaw: number, pitch: number): Vec3 {
  return [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
}

export function angleBetween(a: Vec3, b: Vec3): number {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const la = Math.hypot(...a);
  const lb = Math.hypot(...b);
  return Math.acos(clamp(dot / (la * lb), -1, 1));
}

export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** تصویر کردن نقطه سه‌بعدی (برای نمای جایگزین بدون WebGL) */
export function projectPoint(p: Vec3, cam: Vec3, yaw: number, pitch: number, fovDeg: number, w: number, h: number) {
  const f = lookDirection(yaw, pitch);
  const r: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const u: Vec3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d: Vec3 = [p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]];
  const dz = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  if (dz <= 0.05) return null;
  const dx = d[0] * r[0] + d[1] * r[1] + d[2] * r[2];
  const dy = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
  const scale = h / 2 / Math.tan((fovDeg * Math.PI) / 360);
  return { x: w / 2 + (dx / dz) * scale, y: h / 2 - (dy / dz) * scale, depth: dz };
}
