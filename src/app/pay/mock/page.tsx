import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings, payments } from "@/db/schema";
import { formatToman } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MockGatewayPage({ searchParams }: { searchParams: Promise<{ authority?: string }> }) {
  if ((process.env.PAYMENT_GATEWAY ?? "mock") !== "mock") notFound();
  const { authority } = await searchParams;
  if (!authority) notFound();
  const [row] = await db
    .select({ p: payments, b: bookings })
    .from(payments)
    .innerJoin(bookings, eq(payments.bookingId, bookings.id))
    .where(eq(payments.authority, authority));
  if (!row) notFound();

  return (
    <div className="mx-auto max-w-md">
      <div className="glass rounded-2xl p-6 text-center">
        <div className="mb-2 inline-block rounded-full bg-amber-400/20 px-3 py-1 text-xs text-amber-200">درگاه پرداخت آزمایشی (Sandbox)</div>
        <h1 className="mb-1 text-xl font-black">پرداخت امن</h1>
        <p className="mb-4 text-sm text-neutral-400">این صفحه فقط برای توسعه و تست است و هیچ مبلغی کسر نمی‌شود.</p>
        <dl className="mb-5 space-y-1 rounded-xl bg-neutral-900 p-4 text-sm">
          <div className="flex justify-between">
            <dt>کد رهگیری</dt>
            <dd className="font-mono" dir="ltr">
              {row.b.trackingCode}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt>مبلغ</dt>
            <dd className="font-bold text-emerald-300">{formatToman(row.p.amountToman)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>وضعیت پرداخت</dt>
            <dd>{row.p.status}</dd>
          </div>
        </dl>
        <form method="post" action="/api/v1/payments/mock-pay" className="flex gap-2">
          <input type="hidden" name="authority" value={authority} />
          <button name="result" value="pay" data-testid="mock-pay-ok" className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 font-bold text-white hover:bg-emerald-500">
            پرداخت موفق
          </button>
          <button name="result" value="cancel" data-testid="mock-pay-cancel" className="flex-1 rounded-xl bg-neutral-800 px-4 py-3 hover:bg-neutral-700">
            انصراف / ناموفق
          </button>
        </form>
      </div>
    </div>
  );
}
