import type { Oklch } from 'culori';
import { contrastRatio, normalizeHex, oklchCss, repairContrast } from './contrast';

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

export function parsePalette(input: string) {
  const colors: string[] = [];
  const invalid: string[] = [];
  for (const value of input.split(/[,\r\n]+/).map((part) => part.trim()).filter(Boolean)) {
    const hex = normalizeHex(value);
    if (hex) colors.push(hex);
    else invalid.push(value);
  }
  return { colors, invalid };
}

export function canRepair(color: PaletteColor, { background, target }: PaletteState): boolean {
  return Boolean(normalizeHex(color.draft) && normalizeHex(background.draft))
    && contrastRatio(color.repaired ?? color.hex, background.hex) < target;
}

export function repairPaletteColor(color: PaletteColor, { background, target }: PaletteState): PaletteColor {
  const result = repairContrast(color.hex, background.hex, target);
  if (result.status === 'repaired') {
    return { ...color, repaired: result.color, repairFailed: undefined };
  }
  if (result.status === 'unreachable' && !color.repairFailed) {
    return { ...color, repairFailed: true };
  }
  return color;
}

export const exportFormats = [
  { id: 'css', label: 'CSS変数' },
  { id: 'tailwind-v4', label: 'Tailwind v4' },
  { id: 'tailwind-v3', label: 'Tailwind v3' },
] as const;

type ExportFormat = typeof exportFormats[number]['id'];

export function exportPalette(colors: PaletteColor[], format: ExportFormat): string {
  const values = colors.map(({ repaired, hex }) => repaired ? oklchCss(repaired) : hex);
  if (format === 'tailwind-v3') {
    const entries = values.map((color, index) => `        'palette-${index + 1}': '${color}',`);
    return ['module.exports = {', '  theme: {', '    extend: {', '      colors: {',
      ...entries, '      },', '    },', '  },', '};'].join('\n');
  }
  const prefix = format === 'css' ? '--palette-' : '--color-palette-';
  const rules = values.map((color, index) => `  ${prefix}${index + 1}: ${color};`);
  return [format === 'css' ? ':root {' : '@theme {', ...rules, '}'].join('\n');
}
