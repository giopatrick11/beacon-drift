export interface Player {
  id: string;
  name: string;
  slot: number;
  x: number;
  z: number;
  score: number;
}
export interface Arena {
  code: string;
  host: string;
  round: number;
  winner: string | null;
  goal: number;
  beacon: { x: number; z: number };
  players: Player[];
}
export const colors = [
  "#88ffd1",
  "#e9a8ff",
  "#83c7ff",
  "#ff977b",
  "#fcef87",
  "#bad099",
  "#ff96bc",
  "#c2b6ff",
];
