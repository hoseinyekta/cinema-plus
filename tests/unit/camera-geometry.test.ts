import { describe, expect, it } from "vitest";
import {
  angleBetween,
  baseAngles,
  clampLook,
  distance,
  lookDirection,
  PITCH_LIMIT,
  projectPoint,
  screenCenter,
  seatCameraPose,
  YAW_LIMIT,
  type Vec3,
} from "@/lib/camera-math";
import { seatPosition, type Aisle } from "@/lib/geometry";
import { resolvePrice, type PriceRule } from "@/lib/pricing";
import { signQr, verifyQr, generateTrackingCode } from "@/lib/tickets";

const hall = {
  screenWidth: 12,
  screenHeight: 5.5,
  screenBottomY: 1,
  screenZ: 0,
  seatWidth: 0.55,
  seatPitchX: 0.6,
  rowPitchZ: 1.1,
  firstRowZ: 6,
  floorSlope: 0.03,
};
const aisles: Aisle[] = [{ afterCol: 10, width: 1.2 }];

describe("هندسه سالن (بند ۶.۱)", () => {
  it("مرکز پرده (0, 3.75, 0)", () => {
    expect(screenCenter(hall)).toEqual([0, 3.75, 0]);
  });
  it("z، شیب کف و مرکزسازی x", () => {
    const first = seatPosition(hall, aisles, 20, 1, 1);
    const last = seatPosition(hall, aisles, 20, 14, 20);
    expect(first.z).toBeCloseTo(6, 6);
    expect(last.z).toBeCloseTo(6 + 13 * 1.1, 6);
    expect(last.y).toBeCloseTo(0.03 * last.z, 6);
    expect(first.x + last.x).toBeCloseTo(0, 6); // متقارن حول x=0
    const c10 = seatPosition(hall, aisles, 20, 1, 10);
    const c11 = seatPosition(hall, aisles, 20, 1, 11);
    expect(c11.x - c10.x).toBeCloseTo(0.6 + 1.2, 6); // راهرو
  });
});

describe("دوربین اول‌شخص (بند ۶.۲)", () => {
  it("پس از Tween: موقعیت در ۰٫۰۵ متر و جهت نگاه به مرکز پرده با خطای < ۰٫۱ رادیان", () => {
    for (const [row, col] of [
      [1, 1],
      [5, 10],
      [14, 20],
      [8, 11],
    ]) {
      const seat = seatPosition(hall, aisles, 20, row, col);
      const pose = seatCameraPose(seat, hall);
      // وضعیت نهایی Tween = pose دقیق؛ زاویه‌ها از روی همان محاسبه می‌شوند
      const { yaw, pitch } = baseAngles(pose);
      const fwd = lookDirection(yaw, pitch);
      const toScreen: Vec3 = [
        screenCenter(hall)[0] - pose.position[0],
        screenCenter(hall)[1] - pose.position[1],
        screenCenter(hall)[2] - pose.position[2],
      ];
      expect(distance(pose.position, [seat.x, seat.y + 1.15, seat.z + 0.2])).toBeLessThan(0.05);
      expect(angleBetween(fwd, toScreen)).toBeLessThan(0.1);
    }
  });

  it("دو صندلی متفاوت، زوایای متفاوت", () => {
    const a = baseAngles(seatCameraPose(seatPosition(hall, aisles, 20, 3, 1), hall));
    const b = baseAngles(seatCameraPose(seatPosition(hall, aisles, 20, 12, 20), hall));
    expect(Math.abs(a.yaw - b.yaw)).toBeGreaterThan(0.1);
  });

  it("محدودیت چرخش ±۶۰° افقی و ±۲۵° عمودی", () => {
    const c = clampLook(10, -10);
    expect(c.yaw).toBeCloseTo(YAW_LIMIT, 9);
    expect(c.pitch).toBeCloseTo(-PITCH_LIMIT, 9);
    expect(YAW_LIMIT).toBeCloseTo(Math.PI / 3, 9);
  });

  it("تصویر مرکز پرده در نمای صندلی وسط، وسط تصویر است", () => {
    const seat = seatPosition(hall, aisles, 20, 7, 10);
    const pose = seatCameraPose(seat, hall);
    const { yaw, pitch } = baseAngles(pose);
    const p = projectPoint(screenCenter(hall), pose.position, yaw, pitch, 65, 800, 450)!;
    expect(p.x).toBeCloseTo(400, 3);
    expect(p.y).toBeCloseTo(225, 3);
  });
});

describe("قیمت‌گذاری و QR", () => {
  const rules: PriceRule[] = [
    { id: 1, hallId: 1, seatType: "NORMAL", rowFrom: null, rowTo: null, timeRule: "ANY", amountToman: 100, priority: 0 },
    { id: 2, hallId: 1, seatType: "NORMAL", rowFrom: 1, rowTo: 3, timeRule: "ANY", amountToman: 130, priority: 0 },
    { id: 3, hallId: 1, seatType: "NORMAL", rowFrom: null, rowTo: null, timeRule: "PEAK", amountToman: 150, priority: 2 },
    { id: 4, hallId: 1, seatType: "WOMEN", rowFrom: null, rowTo: null, timeRule: "ANY", amountToman: 90, priority: 0 },
  ];
  it("قانون خاص‌تر در اولویت است", () => {
    const morning = new Date("2030-01-07T06:00:00Z"); // ۰۹:۳۰ تهران، دوشنبه
    const evening = new Date("2030-01-07T16:00:00Z"); // ۱۹:۳۰ تهران
    expect(resolvePrice(rules, { type: "NORMAL", rowIndex: 8 }, morning)).toBe(100);
    expect(resolvePrice(rules, { type: "NORMAL", rowIndex: 2 }, morning)).toBe(130);
    expect(resolvePrice(rules, { type: "NORMAL", rowIndex: 2 }, evening)).toBe(150);
    expect(resolvePrice(rules, { type: "WOMEN", rowIndex: 12 }, evening)).toBe(90);
  });
  it("QR امضاشده قابل تأیید و دست‌کاری‌ناپذیر است", () => {
    const code = generateTrackingCode();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{10}$/);
    const p = signQr(code);
    expect(verifyQr(p)).toEqual({ valid: true, trackingCode: code });
    expect(verifyQr(p.slice(0, -1) + (p.endsWith("a") ? "b" : "a")).valid).toBe(false);
    expect(verifyQr("cp1.ABCDEFGHJK.0000000000000000").valid).toBe(false);
  });
});
