# ADR-0006: امضای بلیت

**تصمیم:** `tracking_code` ۱۰ نویسه از الفبای `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (بدون کاراکترهای مشابه) با `crypto.randomInt`. QR = `cp1.<code>.<HMAC-SHA256(secret, "cp1."+code) در ۱۶ هگز>`؛ کلید `QR_SECRET` از ENV؛ مقایسه با `timingSafeEqual`. `POST /tickets/verify` فقط staff/admin و با گزینه ثبت مصرف اتمی (`UPDATE … WHERE used_at IS NULL`).
