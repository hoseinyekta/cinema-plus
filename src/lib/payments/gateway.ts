import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { payments } from "@/db/schema";

export interface GatewayRequestInput {
  amountToman: number;
  bookingId: number;
  callbackUrl: string;
  description: string;
}
export interface GatewayRequestResult {
  authority: string;
  payUrl: string;
}
export interface GatewayVerifyResult {
  ok: boolean;
  refId?: string;
  raw?: unknown;
}

export interface PaymentGateway {
  readonly name: string;
  request(input: GatewayRequestInput): Promise<GatewayRequestResult>;
  verify(input: { authority: string; amountToman: number }): Promise<GatewayVerifyResult>;
}

/** درگاه آزمایشی: پرداخت فقط وقتی «موفق» است که صفحه Sandbox آن را در دیتابیس علامت زده باشد */
export class MockGateway implements PaymentGateway {
  readonly name = "mock";
  async request(input: GatewayRequestInput): Promise<GatewayRequestResult> {
    const authority = `MOCK${crypto.randomBytes(12).toString("hex").toUpperCase()}`;
    return { authority, payUrl: `/pay/mock?authority=${authority}` };
  }
  async verify({ authority, amountToman }: { authority: string; amountToman: number }): Promise<GatewayVerifyResult> {
    const [p] = await db.select().from(payments).where(eq(payments.authority, authority));
    const raw = (p?.rawPayload ?? {}) as { mockPaid?: boolean };
    if (!p || p.amountToman !== amountToman || !raw.mockPaid) return { ok: false, raw };
    return { ok: true, refId: `MREF${authority.slice(-8)}`, raw };
  }
}

export class ZarinPalGateway implements PaymentGateway {
  readonly name = "zarinpal";
  private get sandbox() {
    return process.env.ZARINPAL_SANDBOX !== "false";
  }
  private get host() {
    return this.sandbox ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";
  }
  private get merchant() {
    const m = process.env.ZARINPAL_MERCHANT_ID;
    if (!m) throw new Error("ZARINPAL_MERCHANT_ID تنظیم نشده است");
    return m;
  }
  async request(input: GatewayRequestInput): Promise<GatewayRequestResult> {
    const res = await fetch(`${this.host}/pg/v4/payment/request.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        merchant_id: this.merchant,
        amount: input.amountToman,
        currency: "IRT",
        description: input.description,
        callback_url: input.callbackUrl,
      }),
    });
    const json = (await res.json()) as { data?: { code?: number; authority?: string } };
    if (json.data?.code !== 100 || !json.data.authority) throw new Error("خطا در اتصال به درگاه زرین‌پال");
    return { authority: json.data.authority, payUrl: `${this.host}/pg/StartPay/${json.data.authority}` };
  }
  async verify({ authority, amountToman }: { authority: string; amountToman: number }): Promise<GatewayVerifyResult> {
    const res = await fetch(`${this.host}/pg/v4/payment/verify.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ merchant_id: this.merchant, amount: amountToman, authority }),
    });
    const json = (await res.json()) as { data?: { code?: number; ref_id?: number } };
    const code = json.data?.code;
    return { ok: code === 100 || code === 101, refId: json.data?.ref_id ? String(json.data.ref_id) : undefined, raw: json };
  }
}

export function getGateway(name?: string): PaymentGateway {
  const n = name ?? process.env.PAYMENT_GATEWAY ?? "mock";
  return n === "zarinpal" ? new ZarinPalGateway() : new MockGateway();
}
