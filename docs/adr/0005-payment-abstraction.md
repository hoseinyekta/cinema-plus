# ADR-0005: انتزاع پرداخت

**تصمیم:** رابط `PaymentGateway { request, verify }` با `MockGateway` (پیش‌فرض) و `ZarinPalGateway` (v4، فعال با `PAYMENT_GATEWAY=zarinpal`). Mock وضعیت «پرداخت‌شده» را در `payments.raw_payload` نگه می‌دارد و `verify` فقط در صورت ثبت آن موفق می‌شود؛ بنابراین فراخوانی مستقیم Callback با `status=OK` بدون پرداخت، بلیت نمی‌سازد. Verify همیشه سمت سرور است و مبلغ از دیتابیس می‌آید. پرداخت دیرهنگام پس از انقضا: اگر صندلی‌ها هنوز آزادند رزرو تأیید می‌شود، وگرنه `REFUND_REQUIRED`.
