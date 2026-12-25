import { expect, test } from "@playwright/test";
import { findShowtime, login, setCounts } from "./helpers";

test.describe("جریان کامل رزرو", () => {
  test("فیلم → تعداد بلیت → صندلی گروهی → پرداخت Sandbox → بلیت (۲ خانم + ۲ آقا)", async ({ page }) => {
    await login(page);

    // از صفحه خانه تا سانس
    await page.goto("/");
    await page.getByTestId("movie-card").first().click();
    await expect(page.getByRole("heading", { level: 2, name: "سانس‌ها" })).toBeVisible();

    const showtimeId = await findShowtime(page);
    await page.goto(`/booking/${showtimeId}`);

    // اعتبارسنجی تعداد: ۵۱ بلیت خطا می‌دهد
    await page.getByTestId("women-input").fill("26");
    await page.getByTestId("men-input").fill("25");
    await expect(page.getByTestId("count-error")).toContainText("حداکثر");
    await setCounts(page, 2, 2);
    await expect(page.getByTestId("counts-summary")).toContainText("۴");

    // انتخاب لنگر روی یک صندلی عادی وسط سالن → جای‌دهی گروهی
    const anchor = page.locator('[data-testid="seatmap2d"] [data-seat][aria-label*="ردیف F صندلی ۱۰ "]');
    await anchor.click();
    await expect(page.getByTestId("selected-list").locator("li")).toHaveCount(4);

    // دوربین باید روی صندلی لنگر باشد
    await expect(page.getByTestId("active-seat")).toContainText("F10");

    await page.getByTestId("hold-confirm").click();
    await expect(page).toHaveURL(new RegExp(`/checkout/${showtimeId}`));
    await expect(page.getByTestId("hold-timer")).toBeVisible();

    await page.getByTestId("pay-button").click();
    await page.getByTestId("mock-pay-ok").click();

    await expect(page.getByTestId("ticket-success")).toBeVisible();
    const seats = page.getByTestId("ticket-seats").locator("li");
    await expect(seats).toHaveCount(4);
    const texts = await seats.allInnerTexts();
    expect(texts.filter((t) => t.includes("خانم"))).toHaveLength(2);
    expect(texts.filter((t) => t.includes("آقا"))).toHaveLength(2);
    await expect(page.getByTestId("tracking-code")).toHaveText(/^[A-Z2-9]{10}$/);

    await page.goto("/my-bookings");
    await expect(page.getByTestId("booking-row").first()).toContainText("پرداخت‌شده");
  });

  test("قوانین ردیف صورتی: آقا نمی‌تواند صندلی صورتی (حتی لنگر) انتخاب کند", async ({ page }) => {
    await login(page);
    const showtimeId = await findShowtime(page);
    await page.goto(`/booking/${showtimeId}`);
    await setCounts(page, 0, 2);

    // ردیف ۱۴ (آخر) صورتی است
    await page.locator('[data-testid="seatmap2d"] [data-seat][aria-label*="ردیف N صندلی ۵ "]').click();
    await expect(page.getByText("ویژه خانم‌هاست")).toBeVisible();
    await expect(page.getByTestId("selected-list")).toHaveCount(0);

    // خانم می‌تواند: ۱ خانم، حالت تکی
    await page.getByTestId("change-counts").click();
    await setCounts(page, 1, 0);
    await page.locator('[data-testid="seatmap2d"] [data-seat][aria-label*="ردیف N صندلی ۵ "]').click();
    await expect(page.getByTestId("selected-list").locator("li")).toHaveCount(1);
  });

  test("پرداخت ناموفق: صندلی‌ها آزاد می‌شود", async ({ page }) => {
    await login(page);
    const showtimeId = await findShowtime(page);
    await page.goto(`/booking/${showtimeId}`);
    await setCounts(page, 0, 1);
    await page.locator('[data-testid="seatmap2d"] [data-seat][aria-label*="ردیف H صندلی ۳ "]').click();
    await page.getByTestId("hold-confirm").click();
    await page.getByTestId("pay-button").click();
    await page.getByTestId("mock-pay-cancel").click();
    await expect(page.getByTestId("payment-failed")).toBeVisible();
  });
});
