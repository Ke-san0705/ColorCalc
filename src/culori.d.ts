declare module 'culori' {
  export type Oklch = { mode: 'oklch'; l: number; c: number; h?: number };
  type LinearRgb = { mode: 'lrgb'; r: number; g: number; b: number };

  export function converter(mode: 'oklch'): (color: string) => Oklch | undefined;
  export function converter(mode: 'lrgb'): (color: string | Oklch) => LinearRgb | undefined;
  export function wcagLuminance(color: string | Oklch): number;
  export function wcagContrast(a: string | Oklch, b: string | Oklch): number;
}
