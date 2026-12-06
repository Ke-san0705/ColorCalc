import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { converter } from 'culori';
import { createServer } from 'vite';

let vite;
let contrast;
let updateContrastSettings;

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  contrast = await vite.ssrLoadModule('/src/contrast.ts');
  ({ updateContrastSettings } = await vite.ssrLoadModule('/src/palette.ts'));
});

after(async () => {
  await vite?.close();
});

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);
}

test('calculates WCAG contrast ratios for known sRGB pairs in either order', () => {
  const { contrastRatio } = contrast;
  near(contrastRatio('#000000', '#FFFFFF'), 21);
  near(contrastRatio('#FFFFFF', '#000000'), 21);
  near(contrastRatio('#ABCDEF', '#ABCDEF'), 1);
  near(contrastRatio('#FF0000', '#FFFFFF'), 3.998476770754);
  near(contrastRatio('#777777', '#FFFFFF'), 4.478089453577);
  near(contrastRatio('#0A0A0A', '#000000'), 1.06070539671);
  near(contrastRatio('#0B0B0B', '#000000'), 1.06693071373);
});

test('normalizes only opaque three- or six-digit HEX colors', () => {
  assert.equal(contrast.normalizeHex(' #abC '), '#AABBCC');
  assert.equal(contrast.normalizeHex('ab12f0'), '#AB12F0');
  for (const invalid of ['', 'red', '#12', '##fff', '#ABCD', '#12345678']) {
    assert.equal(contrast.normalizeHex(invalid), undefined);
  }
});

const toOklch = converter('oklch');
const toLinearRgb = converter('lrgb');

test('warns when a yellow repair darkens enough to change its appearance', () => {
  const { repairContrast, shouldWarnAboutDarkenedYellow } = contrast;
  const yellow = '#E0D080';
  const yellowRepair = repairContrast(yellow, '#FFFFFF', 4.5);
  const grayRepair = repairContrast('#DDDDDD', '#FFFFFF', 4.5);

  assert.equal(yellowRepair.status, 'repaired');
  assert.equal(grayRepair.status, 'repaired');
  assert.equal(shouldWarnAboutDarkenedYellow(yellow, yellowRepair.color), true);
  assert.equal(shouldWarnAboutDarkenedYellow(yellow, toOklch(yellow)), false);
  assert.equal(shouldWarnAboutDarkenedYellow('#DDDDDD', grayRepair.color), false);
});

function expectRepair(foreground, background, target, direction) {
  const original = toOklch(foreground);
  const result = contrast.repairContrast(foreground, background, target);
  assert.equal(result.status, 'repaired');
  const { color } = result;
  assert.equal(color.c, original.c);
  assert.equal(color.h, original.h);
  assert.ok((color.l - original.l) * direction > 0);

  const { r, g, b } = toLinearRgb(color);
  assert.ok([r, g, b].every((channel) => channel >= -1e-12 && channel <= 1 + 1e-12));
  assert.ok(contrast.contrastRatio(contrast.oklchCss(color), background) >= target);
  return color;
}

test('repairs toward the nearest passing lightness while preserving chroma and hue', () => {
  for (const [foreground, background, target, direction] of [
    ['#9090B0', '#FFFFFF', 4.5, -1],
    ['#3B4980', '#000000', 7, 1],
    ['#777777', '#FFFFFF', 4.5, -1],
    ['#A0A0A0', '#FFFFFF', 3, -1],
  ]) {
    const color = expectRepair(foreground, background, target, direction);
    const ratio = contrast.contrastRatio(color, background);
    assert.ok(ratio - target < 0.00001);
    const closer = { ...color, l: color.l - direction * 0.000001 };
    assert.ok(contrast.contrastRatio(closer, background) < target);
  }
});

test('finds a passing color where an sRGB gamut boundary has multiple crossings', () => {
  const color = expectRepair('#000E80', '#8A8A8A', 4.5, -1);
  near(color.l, 0.2782883613);
  assert.ok(toLinearRgb({ ...color, l: color.l + 0.000001 }).r < 0);
});

test('leaves passing colors alone and reports unreachable targets', () => {
  assert.deepEqual(contrast.repairContrast('#0000FF', '#FFFFFF', 4.5), { status: 'already-passing' });
  assert.deepEqual(contrast.repairContrast('#FF0000', '#FFFFFF', 4.5), { status: 'unreachable' });
  assert.deepEqual(contrast.repairContrast('#777777', '#777777', 7), { status: 'unreachable' });
});

test('changing the background or target clears every repair result and keeps the original colors', () => {
  const background = { hex: '#FFFFFF', draft: '#FFFFFF' };
  const target = 4.5;
  const originals = [
    { id: 1, hex: '#777777', draft: '#777' },
    { id: 2, hex: '#9090B0', draft: '#9090B0' },
    { id: 3, hex: '#FF0000', draft: '#FF0000' },
  ];
  const state = {
    background,
    target,
    colors: [
      ...originals.slice(0, 2).map((color) => {
        const result = contrast.repairContrast(color.hex, background.hex, target);
        assert.equal(result.status, 'repaired');
        return { ...color, repaired: result.color };
      }),
      { ...originals[2], repairFailed: true },
    ],
  };

  for (const change of [
    { background: { hex: '#000000', draft: '#000' } },
    { target: 7 },
  ]) {
    const changed = updateContrastSettings(state, change);
    assert.deepEqual(changed, { background, target, ...change, colors: originals });
    assert.deepEqual(updateContrastSettings(changed, { background, target }).colors, originals);
  }

  const sameBackground = { hex: background.hex, draft: '#fff' };
  const unchanged = updateContrastSettings(state, { background: sameBackground, target });
  assert.equal(unchanged.background, sameBackground);
  assert.equal(unchanged.colors, state.colors);
});
