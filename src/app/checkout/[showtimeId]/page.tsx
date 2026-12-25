"use client";

import { useParams } from "next/navigation";
import CheckoutView from "@/features/booking/CheckoutView";

export default function CheckoutPage() {
  const { showtimeId } = useParams<{ showtimeId: string }>();
  const id = Number(showtimeId);
  if (!Number.isInteger(id) || id <= 0) return <p className="text-center text-rose-300">شناسه سانس نامعتبر است.</p>;
  return <CheckoutView showtimeId={id} />;
}
