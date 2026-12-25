import { expect, test } from "@playwright/test";
import { findShowtime, login, setCounts, waitCameraIdle } from "./helpers";

test.describe("سالن سه‌بعدی", () => {
  test("دو صندلی متفاوت: دوربین دقیقاً روی صندلی، رو به پرده و تصاویر متفاوت", async ({ page }) => {
    await login(page);
    const showtimeId = await findShowtime(page);
    const map = await (await page.request.get(`/api/v1/showtimes/${showtimeId}/seat-map`)).json();
    const seatOf = (label: string) => map.seats.find((s: { label: string }) => s.label === label);

    await page.goto(`/booking/${showtimeId}`);
    await setCounts(page, 0, 1);
    await expect(page.getByTestId("hall3d")).toBeVisible();
    await page.waitForFunction(() => document.querySelector('[data-testid="hall3d"]')?.getAttribute("data-stage") === "2");

    const shots: Buffer[] = [];
    for (const label of ["B3", "J18"]) {
      const s = seatOf(label);
      await page.locator(`[data-testid="seatmap2d"] [data-seat="${s.id}"]`).click();
      await waitCameraIdle(page);
      const cam = await page.evaluate(() => window.__cp3d!);
      const d = Math.hypot(cam.position[0] - s.x, cam.position[1] - (s.y + 1.15), cam.position[2] - (s.z + 0.2));
      expect(d).toBeLessThan(0.05);
      // جهت نگاه به مرکز پرده (0, 3.75, 0)
      const to: [number, number, number] = [0 - cam.position[0], 3.75 - cam.position[1], 0 - cam.position[2]];
      const dot = cam.forward[0] * to[0] + cam.forward[1] * to[1] + cam.forward[2] * to[2];
      const angle = Math.acos(Math.min(1, dot / Math.hypot(...to)));
      expect(angle).toBeLessThan(0.1);
      shots.push(await page.getByTestId("hall3d").screenshot());
    }
    expect(shots[0].equals(shots[1])).toBe(false);
  });

  test("چرخش محدود: افقی ±۶۰ و عمودی ±۲۵ درجه", async ({ page }) => {
    await login(page);
    const showtimeId = await findShowtime(page);
    await page.goto(`/booking/${showtimeId}`);
    await setCounts(page, 0, 1);
    await page.locator('[data-testid="seatmap2d"] [data-seat][aria-label*="ردیف F صندلی ۱۰ "]').click();
    await waitCameraIdle(page);
    const base = await page.evaluate(() => window.__cp3d!);
    const box = (await page.getByTestId("hall3d").boundingBox())!;
    await page.mouse.move(box.x + 50, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(box.x + 50 + 3000, box.y + 50 + 3000, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(1200);
    const after = await page.evaluate(() => window.__cp3d!);
    expect(Math.abs(after.yaw - base.yaw)).toBeLessThanOrEqual((60 * Math.PI) / 180 + 0.01);
    expect(Math.abs(after.pitch - base.pitch)).toBeLessThanOrEqual((25 * Math.PI) / 180 + 0.01);
    expect(Math.abs(after.yaw - base.yaw)).toBeGreaterThan(0.5);
  });
});
