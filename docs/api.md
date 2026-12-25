# مرجع API (`/api/v1`)

خطا: `{"error":{"code":"SEAT_CONFLICT","message":"…فارسی…","details":{}}}` — کدهای وضعیت: ۴۰۰/۴۲۲ اعتبارسنجی، ۴۰۱/۴۰۳ دسترسی، ۴۰۹ تعارض، ۴۲۹ Rate Limit.

| متد و مسیر | توضیح |
|---|---|
| `GET /movies?status=now\|upcoming&q=&genre=&page=&size=` | فهرست فیلم‌ها (صفحه‌بندی‌شده) |
| `GET /movies/{id}` | جزئیات فیلم |
| `GET /movies/{id}/showtimes?date=YYYY-MM-DD&cinemaId=` | سانس‌ها |
| `GET /showtimes/{id}/seat-map` | داده یکپارچه نقشه و سه‌بعدی؛ شامل وضعیت و قیمت هر صندلی و Hold کاربر |
| `POST /showtimes/{id}/allocate` `{anchorSeatId,women,men}` | پیشنهاد جای‌دهی بدون قفل |
| `POST /showtimes/{id}/holds` `{seatIds,women,men}` | Hold All-or-Nothing (۴۰۹ با لیست تعارض) |
| `DELETE /showtimes/{id}/holds` | آزادسازی Hold کاربر |
| `POST /bookings` `{showtimeId,customer}` | ساخت رزرو PENDING از Hold فعال |
| `GET /bookings/{id}` | جزئیات رزرو (مالک/ادمین) |
| `POST /payments/{bookingId}/start` | شروع پرداخت؛ `payUrl` |
| `GET /payments/callback` | Callback Idempotent؛ ریدایرکت به بلیت |
| `GET /tickets/{code}` | بلیت + QR (مالک/staff/admin) |
| `POST /tickets/verify` | تأیید بلیت (staff/admin) `{payload\|trackingCode, markUsed}` |
| `POST /auth/register\|login\|refresh\|logout\|forgot-password\|reset-password` | احراز هویت (Access ۱۵ دقیقه، Refresh چرخشی با hash) |
| `GET /auth/me`, `GET /me/bookings` | کاربر جاری و رزروهای او |
| `GET/POST /admin/{movies,cinemas,prices}`; `GET/PATCH/DELETE /admin/{…}/{id}` | CRUD (admin) |
| `GET/POST /admin/halls`, `PATCH/DELETE /admin/halls/{id}`, `GET /admin/halls/{id}/seats` | سالن و ویزارد |
| `PATCH /admin/seats/{id}` | مختصات، نوع، فعال/غیرفعال |
| `GET/POST /admin/showtimes`, `DELETE /admin/showtimes/{id}` | سانس‌ها |
| `GET /admin/bookings`, `GET /admin/bookings/export?format=csv`, `POST /admin/bookings/{id}/cancel` | رزروها |
| `GET /admin/reports/summary?days=` | گزارش |
| `GET /admin/audit-logs` | لاگ |
| `POST /admin/upload` | آپلود پوستر (بررسی Magic Bytes، ≤ ۲MB) |
