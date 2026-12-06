import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('the Pages app renders all six areas and starts with an empty palette', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });

  try {
    assert.equal(vite.config.base, '/ColorCalc/');
    const { App } = await vite.ssrLoadModule('/src/App.tsx');
    const html = renderToStaticMarkup(createElement(App));

    for (const label of [
      '色の電卓', '背景色', '目標レベル', '色はまだありません。',
      '不合格を全部直す', 'CSS変数', 'Tailwind v4', 'Tailwind v3',
      '色の見やすさについて',
    ]) {
      assert.ok(html.includes(label), label);
    }

    assert.match(html, /<button class="repair" type="button" disabled="">/);
  } finally {
    await vite.close();
  }
});

test('the stylesheet uses only the documented color tokens', async () => {
  const css = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
  const design = await readFile(new URL('../DESIGN.md', import.meta.url), 'utf8');
  const documented = [...design.matchAll(/^\| (`\w+`).*?\| `(#[\dA-F]{6})` \|/gm)]
    .map(([, name, value]) => [name.slice(1, -1), value]);
  const declared = [...css.matchAll(/^\s+--(\w+): (#[\dA-F]{6});$/gm)]
    .map(([, name, value]) => [name, value]);

  assert.equal(documented.length, 10);
  assert.deepEqual(Object.fromEntries(declared), Object.fromEntries(documented));
  assert.equal([...css.matchAll(/#[\dA-Fa-f]{3,8}\b/g)].length, declared.length);
});
