import type { Aisle } from "@/lib/geometry";

export type SeatType = "NORMAL" | "WOMEN" | "VIP" | "DISABLED";
export type SeatStatus = "FREE" | "HELD" | "BOOKED" | "DISABLED" | "MINE";

export interface SeatDTO {
  id: number;
  row: number;
  col: number;
  number: number;
  rowLabel: string;
  label: string;
  x: number;
  y: number;
  z: number;
  type: SeatType;
  status: SeatStatus;
  price: number;
  active: boolean;
}

export interface HallDTO {
  id: number;
  name: string;
  cinemaName: string;
  rows: number;
  cols: number;
  screenWidth: number;
  screenHeight: number;
  screenBottomY: number;
  screenZ: number;
  seatWidth: number;
  seatPitchX: number;
  rowPitchZ: number;
  firstRowZ: number;
  floorSlope: number;
  womenRowsCount: number;
  aisles: Aisle[];
}

export interface SeatMapDTO {
  showtime: { id: number; startsAt: string; endsAt: string; movieId: number; movieTitle: string };
  hall: HallDTO;
  seats: SeatDTO[];
  myHold: { seatIds: number[]; expiresAt: string; women: number; men: number } | null;
  serverTime: string;
}

export interface MovieDTO {
  id: number;
  title: string;
  synopsis: string;
  durationMin: number;
  ageRating: string;
  posterPath: string | null;
  releaseStatus: "now" | "upcoming";
  releaseDate: string | null;
  genres: string[];
  cast: { name: string; role: string }[];
}

export interface Paged<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
}

export interface BookingDTO {
  id: number;
  trackingCode: string;
  status: "PENDING" | "PAID" | "CANCELLED" | "EXPIRED";
  womenCount: number;
  menCount: number;
  totalSeats: number;
  totalAmountToman: number;
  cancelReason: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  expiresAt: string | null;
  createdAt: string;
  showtime: {
    id: number;
    startsAt: string;
    endsAt: string;
    movieId: number;
    movieTitle: string;
    posterPath: string | null;
    hallName: string;
    cinemaName: string;
  };
  items: {
    seatId: number;
    label: string;
    rowLabel: string;
    seatNumber: number;
    type: SeatType;
    priceToman: number;
    gender: "WOMAN" | "MAN";
  }[];
}

export interface Me {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  role: "user" | "staff" | "admin";
}
