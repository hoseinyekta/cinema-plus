import Link from "next/link";

const MSG: Record<string, string> = {
  PAYMENT_FAILED: "پرداخت ناموفق بود یا لغو شد. صندلی‌های شما آزاد شد و مبلغی کسر نشده است.",
  REFUND_REQUIRED: "پرداخت انجام شد اما رزرو دیگر معتبر نبود (مهلت تمام شده یا صندلی‌ها گرفته شده بودند). مبلغ طی ۷۲ ساعت کاری بازگردانده می‌شود.",
  NOT_FOUND: "تراکنش یافت نشد.",
  ERROR: "خطایی در تأیید پرداخت رخ داد. اگر مبلغی کسر شده با پشتیبانی تماس بگیرید.",
};

export default async function PaymentResult({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  return (
    <div className="mx-auto max-w-md">
      <div className="glass rounded-2xl p-6 text-center">
        <div className="mb-3 text-5xl">⚠️</div>
        <h1 className="mb-2 text-xl font-black">پرداخت تکمیل نشد</h1>
        <p className="mb-5 text-sm leading-7 text-neutral-300" data-testid="payment-failed">
          {MSG[reason ?? ""] ?? MSG.ERROR}
        </p>
        <Link href="/" className="rounded-xl bg-amber-400 px-5 py-2.5 font-bold text-black">
          بازگشت به فیلم‌ها
        </Link>
      </div>
    </div>
  );
}
