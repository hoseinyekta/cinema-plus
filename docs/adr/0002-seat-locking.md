# ADR-0002: روش قفل صندلی

**تصمیم:** قفل خوش‌بینانه/پیش‌بینانه در PostgreSQL، بدون Redis. هر Hold/رزرو/تأیید پرداخت در یک تراکنش با `SELECT … FOR UPDATE OF showtime_seats ORDER BY id` اجرا می‌شود. ردیف‌های درخواستی و Hold‌های فعلی همان کاربر با یک کوئری قفل می‌شوند تا ترتیب قفل برای همه تراکنش‌ها یکسان باشد (جلوگیری از Deadlock). در تعارض: `ApiError 409 SEAT_CONFLICT` پرتاب و تراکنش Rollback می‌شود (All-or-Nothing).

**انقضا:** Hold منقضی در هر کوئری آزاد محسوب می‌شود؛ Job ۶۰ ثانیه‌ای پاک‌سازی می‌کند. TTL از `HOLD_TTL_MINUTES`.

**تأیید:** تست ۲۰ درخواست موازی روی یک صندلی: ۱ موفق، ۱۹ × ۴۰۹ (`tests/integration/concurrency.test.ts`).
