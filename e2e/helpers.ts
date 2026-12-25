import { expect, type Page } from "@playwright/test";

export const USER = { phone: "09120000001", password: process.env.SEED_USER_PASSWORD ?? "User@12345" };

export async function login(page: Page) {
  await page.goto("/auth");
  await page.getByTestId("auth-phone").fill(USER.phone);
  await page.getByTestId("auth-password").fill(USER.password);
  await page.getByTestId("auth-submit").click();
  await expect(page.getByText("بلیت‌های من")).toBeVisible();
}

/** یک سانس با صندلی خالی کافی را از API پیدا می‌کند */
export async function findShowtime(page: Page): Promise<number> {
  const movies = await (await page.request.get("/api/v1/movies?status=now&size=20")).json();
  for (const m of movies.items) {
    const st = await (await page.request.get(`/api/v1/movies/${m.id}/showtimes`)).json();
    const hit = st.items.find((s: { freeSeats: number; hallName: string }) => s.freeSeats > 100 && s.hallName === "سالن A");
    if (hit) return hit.id;
  }
  throw new Error("سانس مناسب یافت نشد");
}

export async function setCounts(page: Page, women: number, men: number) {
  await page.getByTestId("women-input").fill(String(women));
  await page.getByTestId("men-input").fill(String(men));
  await page.getByTestId("count-confirm").click();
}

export async function waitCameraIdle(page: Page) {
  await page.waitForFunction(() => window.__cp3d && !window.__cp3d.locked, undefined, { timeout: 10_000 });
  await page.waitForTimeout(400);
}
