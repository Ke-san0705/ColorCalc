import type { Oklch } from 'culori';

export type HexField = { hex: string; draft: string };
export type PaletteColor = HexField & {
  id: number;
  repaired?: Oklch;
  repairFailed?: boolean;
};

type ContrastSettings = { background: HexField; target: number };

export type PaletteState = ContrastSettings & { colors: PaletteColor[] };

export function updateContrastSettings(state: PaletteState, settings: Partial<ContrastSettings>): PaletteState {
  const next = { ...state, ...settings };
  if (next.background.hex === state.background.hex && next.target === state.target) {
    return next;
  }

  return {
    ...next,
    colors: state.colors.map((color) => {
      if (!color.repaired && !color.repairFailed) return color;
      return { id: color.id, hex: color.hex, draft: color.draft };
    }),
  };
}
