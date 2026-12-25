export interface HallGeometry {
  screenWidth: number;
  screenHeight: number;
  screenBottomY: number;
  screenZ: number;
  seatWidth: number;
  seatPitchX: number;
  rowPitchZ: number;
  firstRowZ: number;
  floorSlope: number;
}

export interface Aisle {
  afterCol: number;
  width: number;
}

export function floorY(g: Pick<HallGeometry, "floorSlope">, z: number): number {
  return g.floorSlope * z;
}

export function xRaw(g: Pick<HallGeometry, "seatPitchX">, aisles: Aisle[], col: number): number {
  let sum = col * g.seatPitchX;
  for (const a of aisles) if (a.afterCol < col) sum += a.width;
  return sum;
}

/** مختصات صندلی طبق بند ۶.۱ (ردیف و ستون ۱-مبنا) */
export function seatPosition(g: HallGeometry, aisles: Aisle[], cols: number, row: number, col: number) {
  const offset = (xRaw(g, aisles, 1) + xRaw(g, aisles, cols)) / 2;
  const z = g.firstRowZ + (row - 1) * g.rowPitchZ;
  return { x: xRaw(g, aisles, col) - offset, y: floorY(g, z), z };
}

export function rowLabel(row: number): string {
  return row >= 1 && row <= 26 ? String.fromCharCode(64 + row) : `R${row}`;
}

export const round3 = (n: number) => Math.round(n * 1000) / 1000;
