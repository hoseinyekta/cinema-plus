"use client";

import { useParams } from "next/navigation";
import BookingView from "@/features/booking/BookingView";

export default function BookingPage() {
  const { showtimeId } = useParams<{ showtimeId: string }>();
  const id = Number(showtimeId);
  if (!Number.isInteger(id) || id <= 0) return <p className="text-center text-rose-300">شناسه سانس نامعتبر است.</p>;
  return <BookingView showtimeId={id} />;
}
