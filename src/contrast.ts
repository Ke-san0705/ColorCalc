import { converter, wcagContrast, wcagLuminance, type Oklch } from 'culori';

const toOklch = converter('oklch');
const toLinearRgb = converter('lrgb');
const gamutTolerance = 1e-12;
const contrastMargin = 1e-6;

// This is the background luminance at which black and white have equal contrast.
const directionBoundary = Math.sqrt(0.05 * 1.05) - 0.05;

export function normalizeHex(input: string): string | undefined {
  const digits = input.trim().replace(/^#/, '').toUpperCase();

  if (/^[0-9A-F]{3}$/.test(digits)) {
    return '#' + [...digits].map((digit) => digit.repeat(2)).join('');
  }
  if (/^[0-9A-F]{6}$/.test(digits)) {
    return '#' + digits;
  }
  return undefined;
}

export function contrastRatio(color: string | Oklch, background: string): number {
  return wcagContrast(color, background);
}

export type RepairResult =
  | { status: 'already-passing' }
  | { status: 'repaired'; color: Oklch }
  | { status: 'unreachable' };

type Constraint = { value: (lightness: number) => number; min: number; max: number };

// At fixed H and C, each linear RGB channel and WCAG luminance is a
// cubic in L with leading coefficient 1. Split the search at extrema
// so that even a gamut exit followed by re-entry is handled.
function turningPoints(value: Constraint['value']): number[] {
  const center = value(0);
  const negative = value(-1);
  const positive = value(1);
  const quadratic = (positive + negative) / 2 - center;
  const linear = (positive - negative) / 2 - 1;
  const discriminant = quadratic ** 2 - 3 * linear;
  if (discriminant <= 0) return [];
  const root = Math.sqrt(discriminant);
  return [(-quadratic - root) / 3, (-quadratic + root) / 3];
}

function bisect(failing: number, passing: number, test: (l: number) => boolean): number {
  for (let step = 0; step < 48; step += 1) {
    const lightness = (failing + passing) / 2;
    if (test(lightness)) passing = lightness;
    else failing = lightness;
  }
  return passing;
}

function constrain(
  start: number, end: number, { value, min, max }: Constraint,
): [number, number] | undefined {
  const first = value(start);
  const last = value(end);
  if (Math.max(first, last) < min || Math.min(first, last) > max) return undefined;

  if (first < min) start = bisect(start, end, (l) => value(l) >= min);
  if (first > max) start = bisect(start, end, (l) => value(l) <= max);
  if (last < min) end = bisect(end, start, (l) => value(l) >= min);
  if (last > max) end = bisect(end, start, (l) => value(l) <= max);
  return [start, end];
}

export function repairContrast(input: string | Oklch, background: string, target: number): RepairResult {
  if (contrastRatio(input, background) >= target) {
    return { status: 'already-passing' };
  }

  const original = typeof input === 'string' ? toOklch(input)! : input;
  const atLightness = (l: number): Oklch => ({ ...original, l });
  const backgroundLuminance = wcagLuminance(background);
  const darken = backgroundLuminance >= directionBoundary;
  const endpoint = darken ? 0 : 1;
  const luminance = (l: number) => wcagLuminance(atLightness(l));
  const luminanceConstraint = (ratio: number): Constraint => ({
    value: luminance,
    min: darken ? -Infinity : (backgroundLuminance + 0.05) * ratio - 0.05,
    max: darken ? (backgroundLuminance + 0.05) / ratio - 0.05 : Infinity,
  });

  const constraints: Constraint[] = (['r', 'g', 'b'] as const).map((channel) => ({
    value: (l) => toLinearRgb(atLightness(l))![channel],
    min: -gamutTolerance,
    max: 1 + gamutTolerance,
  }));
  constraints.push(luminanceConstraint(target));

  const direction = darken ? -1 : 1;
  const bounds = constraints.flatMap(({ value }) => turningPoints(value))
    .filter((l) => (l - original.l) * direction > 0 && (endpoint - l) * direction > 0)
    .sort((a, b) => (a - b) * direction);
  const segments = [original.l, ...bounds, endpoint];

  for (let index = 1; index < segments.length; index += 1) {
    let range: [number, number] | undefined = [segments[index - 1], segments[index]];
    for (const constraint of constraints) {
      range = constrain(...range, constraint);
      if (!range) break;
    }

    if (range) {
      const buffered = constrain(...range, luminanceConstraint(target + contrastMargin));
      const color = atLightness((buffered ?? range)[0]);
      if (contrastRatio(color, background) >= target) return { status: 'repaired', color };
    }
  }

  return { status: 'unreachable' };
}

export function oklchCss({ l, c, h }: Oklch): string {
  return `oklch(${l} ${c} ${h ?? 0})`;
}

export function shouldWarnAboutDarkenedYellow(hex: string, repaired: Oklch): boolean {
  const { l, c, h } = toOklch(hex)!;
  // Approximate the change in appearance for yellows that move substantially darker.
  return h !== undefined && h >= 80 && h <= 115 && c >= 0.04 && l - repaired.l >= 0.1;
}
