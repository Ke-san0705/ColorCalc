import { useState, type KeyboardEvent } from 'react';
import { exportFormats, exportPalette, type PaletteColor } from './palette';

export function PaletteExport({ colors }: { colors: PaletteColor[] }) {
  const [active, setActive] = useState(0);
  const [copyResult, setCopyResult] = useState<{ code: string; message: string }>();
  const format = exportFormats[active];
  const code = colors.length ? exportPalette(colors, format.id) : '';

  function selectTab(index: number) {
    setActive(index);
    setCopyResult(undefined);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const count = exportFormats.length;
    const next = {
      ArrowRight: (active + 1) % count,
      ArrowLeft: (active + count - 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (typeof next !== 'number') return;
    event.preventDefault();
    selectTab(next);
    event.currentTarget.querySelectorAll('button')[next]?.focus();
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyResult({ code, message: 'コピーしました。' });
    } catch {
      setCopyResult({ code, message: 'コピーできませんでした。表示されたコードを選択してコピーしてください。' });
    }
  }

  return (
    <section className="panel" aria-labelledby="export-title">
      <h2 id="export-title">書き出し</h2>
      <div className="export-formats" role="tablist" aria-label="書き出し形式" onKeyDown={onTabKeyDown}>
        {exportFormats.map(({ id, label }, index) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`export-tab-${id}`}
            aria-controls={`export-panel-${id}`}
            aria-selected={index === active}
            tabIndex={index === active ? 0 : -1}
            onClick={() => selectTab(index)}
          >
            {label}
          </button>
        ))}
      </div>
      {exportFormats.map(({ id }, index) => (
        <div
          key={id}
          className="export-panel"
          role="tabpanel"
          id={`export-panel-${id}`}
          aria-labelledby={`export-tab-${id}`}
          hidden={index !== active}
          tabIndex={0}
        >
          {index === active && (code ? (
            <>
              <pre className="export-code" tabIndex={0}><code>{code}</code></pre>
              <div className="button-row">
                <button type="button" onClick={copyCode}>コピー</button>
                <p role="status">{copyResult?.code === code && copyResult.message}</p>
              </div>
            </>
          ) : <p className="muted">パレットに色があると、ここにコードが並びます。</p>)}
        </div>
      ))}
    </section>
  );
}
