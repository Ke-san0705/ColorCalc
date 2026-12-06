import { normalizeHex } from './contrast';
import type { HexField, PaletteState } from './palette';

const storageKey = 'colorcalc:palette';

function readField(value: unknown): HexField | undefined {
  if (!value || typeof value !== 'object' || !('hex' in value) || typeof value.hex !== 'string') return undefined;
  const hex = normalizeHex(value.hex);
  return hex ? { hex, draft: hex } : undefined;
}

function readRepair(value: unknown) {
  if (!value || typeof value !== 'object') return undefined;
  const { mode, l, c, h } = value as Record<string, unknown>;
  if (mode === 'oklch' && typeof l === 'number' && l >= 0 && l <= 1
    && typeof c === 'number' && Number.isFinite(c) && c >= 0
    && (h === undefined || (typeof h === 'number' && Number.isFinite(h)))) {
    return { mode, l, c, h } as const;
  }
  return undefined;
}

export function loadPalette(fallback: PaletteState, targets: number[]): PaletteState {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (!saved || !Array.isArray(saved.colors)) return fallback;
    return {
      background: readField(saved.background) ?? fallback.background,
      target: targets.includes(saved.target) ? saved.target : fallback.target,
      colors: (saved.colors as unknown[]).flatMap((value, index) => {
        const field = readField(value);
        if (!field) return [];
        const repaired = value && typeof value === 'object' && 'repaired' in value
          ? readRepair(value.repaired)
          : undefined;
        return [{ ...field, id: index + 1, repaired }];
      }),
    };
  } catch {
    return fallback;
  }
}

export function savePalette({ background, target, colors }: PaletteState) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      background: { hex: background.hex },
      target,
      colors: colors.map(({ hex, repaired }) => ({ hex, repaired })),
    }));
  } catch {
    // The palette stays usable when browser storage is unavailable.
  }
}
