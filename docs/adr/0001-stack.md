# ADR-0001: انتخاب پشته (انحراف از FastAPI)

**وضعیت:** پذیرفته‌شده

**زمینه:** پرامپت FastAPI/SQLAlchemy/Alembic + Vite/pnpm-monorepo را خواسته بود. محیط اجرای این پروژه یک اپلیکیشن Next.js با Drizzle ORM و PostgreSQL است و پیش‌نمایش/اعتبارسنجی فقط با همین پشته انجام می‌شود.

**تصمیم:** سرور و کلاینت در یک اپلیکیشن Next.js 16 (App Router) با TypeScript `strict`، Zod، Drizzle، TanStack Query، Zustand، React Three Fiber و GSAP. «منبع حقیقت الگوریتم فقط در بک‌اند» حفظ شد: `lib/allocation.ts` فقط در Route Handler اجرا می‌شود و UI از `POST /allocate` استفاده می‌کند.

**پیامدها:** استقرار ساده‌تر (یک سرویس + DB)؛ از دست رفتن OpenAPI خودکار FastAPI (در محدودیت‌ها ثبت شد).
