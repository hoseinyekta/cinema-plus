# معماری

## لایه‌ها

1. **Route Handlers** (`src/app/api/v1/**`): اعتبارسنجی ورودی با Zod، احراز هویت/RBAC، فرمت ثابت خطا `{error:{code,message,details}}`.
2. **Services** (`src/lib/services`): منطق کسب‌وکار و تراکنش‌ها (Hold، رزرو، پرداخت، سالن).
3. **دامنه خالص** (`allocation.ts`, `pricing.ts`, `geometry.ts`, `camera-math.ts`, `tickets.ts`): بدون وابستگی به DB؛ کاملاً قابل تست.
4. **داده** (`src/db/schema.ts`, Drizzle): قیود یکتایی، کلید خارجی و ایندکس.
5. **فرانت** (`features/*`): یک Zustand Store مشترک بین نقشه دوبعدی، سه‌بعدی و پنل رزرو.

## جریان رزرو و Hold

```mermaid
sequenceDiagram
  participant U as کاربر
  participant W as وب (React)
  participant A as API
  participant D as PostgreSQL
  U->>W: انتخاب سانس و تعداد خانم/آقا
  W->>A: GET seat-map (polling هر ۵ ثانیه)
  U->>W: کلیک روی لنگر
  W->>A: POST allocate (بدون قفل)
  A-->>W: پیشنهاد صندلی‌ها و جنسیت
  U->>W: تأیید
  W->>A: POST holds
  A->>D: BEGIN; SELECT … FOR UPDATE (مرتب‌شده)؛ بررسی تعارض؛ UPDATE HELD; COMMIT
  alt تعارض
    A-->>W: 409 SEAT_CONFLICT (هیچ صندلی قفل نمی‌شود)
  else موفق
    A-->>W: 201 + expiresAt
  end
  W->>A: POST bookings (از Hold کاربر؛ قیمت سمت سرور)
  W->>A: POST payments/{id}/start
  A-->>W: payUrl
  U->>A: GET payments/callback
  A->>D: Verify با درگاه؛ BEGIN; FOR UPDATE booking+payment؛ BOOKED/PAID/ticket; COMMIT
  A-->>U: ریدایرکت به /ticket/{code}
```

## نمودار ER

```mermaid
erDiagram
  users ||--o{ bookings : places
  users ||--o{ refresh_tokens : has
  cinemas ||--o{ halls : has
  halls ||--o{ hall_aisles : has
  halls ||--o{ seats : has
  halls ||--o{ prices : has
  movies ||--o{ showtimes : screened
  halls ||--o{ showtimes : hosts
  showtimes ||--o{ showtime_seats : has
  seats ||--o{ showtime_seats : "per showtime"
  showtimes ||--o{ bookings : for
  bookings ||--o{ booking_items : contains
  seats ||--o{ booking_items : reserved
  bookings ||--o{ payments : paid_by
  bookings ||--|| tickets : issues
  users ||--o{ audit_logs : acts
```

## هم‌زمانی

- `showtime_seats` به ازای هر (سانس، صندلی) یک ردیف دارد (یکتا). Hold/رزرو/پرداخت با `SELECT … FOR UPDATE` و **ترتیب قفل ثابت** (`ORDER BY id`) انجام می‌شود؛ بنابراین Deadlock رخ نمی‌دهد.
- Hold منقضی در همه کوئری‌ها «آزاد» حساب می‌شود (`status='HELD' AND hold_expires_at <= now()`). Job هر ۶۰ ثانیه (در `instrumentation.ts`) آن‌ها را پاک می‌کند.
- Callback پرداخت: قفل ردیف booking و payment، بررسی مجدد وضعیت در تراکنش؛ تکرار = همان نتیجه، بدون بلیت دوم.
- تعارض زمانی سانس‌ها: `pg_advisory_xact_lock(hallId)` + بررسی هم‌پوشانی با ۱۵ دقیقه پاک‌سازی.

## هندسه و دوربین

فرمول‌ها در `lib/geometry.ts` (محور Y بالا، پرده در z=0، `x_raw(c)=c·pitch+Σaisle`، مرکزسازی، `y=slope·z`). دوربین (`lib/camera-math.ts`): `position=(x, y+1.15, z+0.2)`، هدف `(0,3.75,0)`، FOV=65 ثابت، Tween با GSAP `power3.inOut` ۱٫۲۵ ثانیه، چرخش ±۶۰°/±۲۵° با Damping. وضعیت دوربین برای تست در `window.__cp3d` منتشر می‌شود.
