import { create } from "zustand";

export interface Proposal {
  anchorSeatId: number;
  seats: { seatId: number; gender: "WOMAN" | "MAN"; label: string; row: number; col: number }[];
  warnings: string[];
  rowSummary: { rowIndex: number; rowLabel: string; count: number }[];
}

interface BookingState {
  showtimeId: number | null;
  women: number;
  men: number;
  countsSet: boolean;
  mode: "group" | "manual";
  selectedSeatIds: number[];
  focusedSeatId: number | null;
  activeSeatId: number | null;
  hoverSeatId: number | null;
  proposal: Proposal | null;
  init: (showtimeId: number) => void;
  setCounts: (women: number, men: number) => void;
  setMode: (m: "group" | "manual") => void;
  setSelected: (ids: number[]) => void;
  setActive: (id: number | null) => void;
  setFocused: (id: number | null) => void;
  setHover: (id: number | null) => void;
  setProposal: (p: Proposal | null) => void;
  clearSelection: () => void;
  reset: () => void;
}

const empty = {
  women: 0,
  men: 0,
  countsSet: false,
  mode: "group" as const,
  selectedSeatIds: [] as number[],
  focusedSeatId: null,
  activeSeatId: null,
  hoverSeatId: null,
  proposal: null,
};

/** یک Store مشترک برای نقشه دوبعدی، نمای سه‌بعدی و پنل رزرو */
export const useBooking = create<BookingState>((set, get) => ({
  showtimeId: null,
  ...empty,
  init: (showtimeId) => {
    if (get().showtimeId !== showtimeId) set({ ...empty, showtimeId });
  },
  setCounts: (women, men) =>
    set({ women, men, countsSet: true, selectedSeatIds: [], proposal: null, activeSeatId: null, focusedSeatId: null }),
  setMode: (mode) => set({ mode }),
  setSelected: (selectedSeatIds) => set({ selectedSeatIds }),
  setActive: (activeSeatId) => set({ activeSeatId, focusedSeatId: activeSeatId }),
  setFocused: (focusedSeatId) => set({ focusedSeatId }),
  setHover: (hoverSeatId) => set({ hoverSeatId }),
  setProposal: (proposal) => set({ proposal }),
  clearSelection: () => set({ selectedSeatIds: [], proposal: null, activeSeatId: null, focusedSeatId: null }),
  reset: () => set({ ...empty, showtimeId: null }),
}));
