/** Canvas-safe hex values of the pigment tokens in globals.css. Keep in sync. */
export const PIGMENT = {
  ink: "#1b2b66",
  tide: "#3c6bb3",
  glacial: "#a9c5dc",
  coral: "#df6a42",
  saffron: "#e5a93b",
  rinse: "#1d1b24",
  paper: "#f6f2ea",
  bath: "#e8eff3",
} as const;

/** The three meters of every scenario, each owning one pigment. */
export const METER_PIGMENTS = [
  { id: "morale", label: "Мораль", color: PIGMENT.coral },
  { id: "trust", label: "Доверие", color: PIGMENT.ink },
  { id: "deadline", label: "Сроки", color: PIGMENT.saffron },
] as const;

export type MeterId = (typeof METER_PIGMENTS)[number]["id"];

export const SHEET_PALETTES = {
  tide: [PIGMENT.ink, PIGMENT.tide, PIGMENT.glacial, PIGMENT.paper, PIGMENT.coral],
  dusk: [PIGMENT.ink, PIGMENT.coral, PIGMENT.paper, PIGMENT.saffron, PIGMENT.tide],
  saffron: [PIGMENT.saffron, PIGMENT.paper, PIGMENT.coral, PIGMENT.ink, PIGMENT.glacial],
  glacier: [PIGMENT.glacial, PIGMENT.paper, PIGMENT.tide, PIGMENT.ink, PIGMENT.saffron],
} as const;
