# سینماپلاس (CinemaPlus)

سامانه رزرو بلیت سینما با **نقشه دوبعدی + سالن سه‌بعدی (دید اول‌شخص از هر صندلی)**، جای‌دهی گروهی هوشمند، ردیف‌های ویژه خانم‌ها، قفل هم‌زمانی روی PostgreSQL، پرداخت Sandbox، بلیت QR امضاشده و پنل مدیریت.

> ⚠️ **انحراف از پرامپت اولیه (ADR-0001):** این ریپو روی پشته‌ی پلتفرم اجرایی ساخته شد: **Next.js 16 (App Router) + TypeScript strict + Drizzle ORM + PostgreSQL**؛ نه FastAPI/Vite/Alembic و pnpm-monorepo. تمام منطق سرور (جای‌دهی، Hold، قیمت، پرداخت) در Route Handlerهای Next.js و ماژول‌های `src/lib` است و فرانت از همان API استفاده می‌کند.

## اجرای سریع با Docker

```bash
docker compose up --build
# http://localhost:3000
```
اسکیما خودکار اعمال می‌شود و در اولین اجرا Seed (۹ فیلم، ۲ سینما، ۲ سالن، سانس ۷ روز آینده، رزروهای نمونه) ساخته می‌شود.

## اجرای محلی

```bash
cp .env.example .env            # DATABASE_URL را تنظیم کنید
npm install
npx drizzle-kit push --force    # ساخت جداول
npx tsx scripts/seed.ts         # (اختیاری) Seed دستی؛ در اجرای سرور اگر دیتابیس خالی باشد خودکار انجام می‌شود
npm run build && npm run start  # یا npm run dev
```

## تست‌ها

```bash
npx vitest run tests/unit          # الگوریتم جای‌دهی، هندسه، دوربین، قیمت، QR
npx vitest run tests/integration   # هم‌زمانی (۲۰ درخواست موازی)، All-or-Nothing، انقضا، Callback تکراری (نیاز به DB)
npx playwright install chromium
npm run build && npm run start &   # سپس:
npx playwright test                # E2E + تست بصری سه‌بعدی
npx tsc --noEmit                   # Type check
```

## حساب‌های آزمایشی

| نقش | موبایل | رمز (از `.env`) |
|---|---|---|
| مدیر | 09120000000 | `SEED_ADMIN_PASSWORD` (پیش‌فرض `Admin@12345`) |
| کاربر | 09120000001 | `SEED_USER_PASSWORD` (پیش‌فرض `User@12345`) |
| مسئول ورودی | 09120000002 | `SEED_STAFF_PASSWORD` (پیش‌فرض `Staff@12345`) |

## متغیرهای محیطی

| نام | توضیح |
|---|---|
| `DATABASE_URL` | آدرس PostgreSQL |
| `JWT_SECRET` | کلید امضای Access Token (۱۵ دقیقه) |
| `QR_SECRET` | کلید HMAC برای QR بلیت؛ هرگز در کد نیست |
| `HOLD_TTL_MINUTES` | مدت Hold صندلی (پیش‌فرض ۱۰) |
| `PAYMENT_GATEWAY` | `mock` یا `zarinpal` |
| `ZARINPAL_MERCHANT_ID` / `ZARINPAL_SANDBOX` | تنظیمات زرین‌پال |
| `FILL_STRATEGY` | `anchor_distance` (پیش‌فرض) یا `column_asc` |
| `APP_URL` | آدرس عمومی برای Callback پرداخت (اختیاری) |
| `COOKIE_SECURE` | `true` پشت HTTPS |
| `EXPOSE_RESET_TOKEN` | فقط توسعه: بازگرداندن کد بازیابی رمز در پاسخ API |
| `SEED_*_PASSWORD` | رمز حساب‌های Seed |

## ساختار

```text
src/
├── app/                  صفحات (خانه، فیلم، رزرو، پرداخت، بلیت، بلیت‌های من، ورود، admin/*، staff/verify) و api/v1/*
├── components/ui/        Button, Card, Modal, Stepper, Toast, Skeleton, Field
├── features/             booking, seatmap2d, hall3d (Hall3D + Fallback), auth, admin
├── lib/                  allocation (الگوریتم), geometry, camera-math, pricing, tickets, auth, errors
│   ├── services/         holds, bookings, payments, seat-map, halls, admin-bookings
│   └── payments/         gateway (Interface + MockGateway + ZarinPalGateway)
├── db/                   schema.ts, seed.ts
└── store/                Zustand (selection, focus, hover…)
tests/ (unit, integration)  e2e/ (Playwright)  docs/  scripts/
```

مستندات: [`docs/architecture.md`](docs/architecture.md) · [`docs/admin-guide.md`](docs/admin-guide.md) · [`docs/api.md`](docs/api.md) · [`docs/limitations.md`](docs/limitations.md) · [`docs/roadmap.md`](docs/roadmap.md) · [`docs/adr/`](docs/adr)
