# ADR-0008: احراز هویت و ساده‌سازی‌های مدل داده

- **JWT:** Access ۱۵ دقیقه (HS256، کوکی `httpOnly`, `SameSite=Lax`)، Refresh ۳۰ روزه با **چرخش** و ذخیره SHA-256؛ استفاده مجدد از Refresh باطل‌شده کل نشست‌های کاربر را باطل می‌کند. کلاینت در ۴۰۱ یک بار `/auth/refresh` را صدا می‌زند.
- **هش رمز:** `crypto.scrypt` (N=16384) چون Argon2id بدون وابستگی بومی در Node 22 در دسترس نیست؛ فرمت هش نسخه‌دار است (`scrypt$salt$key`) و مهاجرت به Argon2id ممکن است.
- **مدل داده:** ژانر و بازیگران روی `movies` (`text[]`, `jsonb`) برای سادگی؛ `rows_count/cols_count` به `halls` اضافه شد؛ `VIP` به نوع صندلی اضافه شد تا قیمت VIP پشتیبانی شود؛ `used_at` به `tickets` و `hold_women/hold_men` به `showtime_seats` اضافه شد تا ترکیب خانم/آقا بین Hold و رزرو حفظ شود.
- **Rate limit:** پنجره ثابت در حافظه (ورود ۱۵/دقیقه، ثبت‌نام ۱۰، Hold ۶۰، Allocate ۱۲۰).
