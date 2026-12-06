import { useState, type FormEvent } from 'react';
import { contrastRatio, normalizeHex, oklchCss, repairContrast } from './contrast';
import { updateContrastSettings, type HexField, type PaletteColor, type PaletteState } from './palette';

const white = '#FFFFFF';
const black = '#000000';
const initialColor = '#777777';
const targets = [
  { value: 4.5, label: 'AA 通常文字（4.5:1）' },
  { value: 3, label: 'AA 大きな文字（3:1）' },
  { value: 7, label: 'AAA（7:1）' },
];

function hexField(hex: string): HexField {
  return { hex, draft: hex };
}

function ColorField({
  id, label, field, onChange,
}: {
  id: string;
  label: string;
  field: HexField;
  onChange: (field: HexField) => void;
}) {
  const invalid = normalizeHex(field.draft) === undefined;
  const errorId = `${id}-error`;

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="color-field">
        <input
          className="swatch"
          type="color"
          aria-label={`${label}のカラーピッカー`}
          value={field.hex.toLowerCase()}
          onChange={(event) => onChange(hexField(event.currentTarget.value.toUpperCase()))}
        />
        <input
          id={id}
          type="text"
          value={field.draft}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(event) => {
            const draft = event.currentTarget.value;
            onChange({ draft, hex: normalizeHex(draft) ?? field.hex });
          }}
          onBlur={() => {
            if (!invalid) onChange(hexField(field.hex));
          }}
        />
      </div>
      {invalid && <p id={errorId} className="field-error">HEX を3桁または6桁で入力してください。</p>}
    </div>
  );
}

export function App() {
  const [{ background, target, colors }, setPalette] = useState<PaletteState>(() => ({
    background: hexField(white),
    target: targets[0].value,
    colors: [],
  }));
  const [newColor, setNewColor] = useState(() => hexField(initialColor));
  const [nextId, setNextId] = useState(1);

  function setBackground(field: HexField) {
    setPalette((current) => updateContrastSettings(current, { background: field }));
  }

  function setTarget(target: number) {
    setPalette((current) => updateContrastSettings(current, { target }));
  }

  function setColors(update: (colors: PaletteColor[]) => PaletteColor[]) {
    setPalette((current) => ({ ...current, colors: update(current.colors) }));
  }

  function addColor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!normalizeHex(newColor.draft)) return;
    setColors((current) => [...current, { ...hexField(newColor.hex), id: nextId }]);
    setNextId(nextId + 1);
  }

  function updateColor(id: number, update: (color: PaletteColor, state: PaletteState) => PaletteColor) {
    setPalette((current) => ({
      ...current,
      colors: current.colors.map((color) => color.id === id ? update(color, current) : color),
    }));
  }

  function repairColor(id: number) {
    updateColor(id, (color, { background, target }) => {
      const result = repairContrast(color.hex, background.hex, target);
      if (result.status === 'repaired') {
        return { ...color, repaired: result.color, repairFailed: undefined };
      }
      if (result.status === 'unreachable') {
        return { ...color, repairFailed: true };
      }
      return color;
    });
  }

  return (
    <>
      <header className="page-header">
        <h1>色の電卓</h1>
        <p>背景に埋もれる色を、色味を保ったまま読みやすく。</p>
      </header>

      <main>
        <section className="panel settings" aria-label="判定の設定">
          <div className="background-settings">
            <ColorField id="background" label="背景色" field={background} onChange={setBackground} />
            <div className="button-row" role="group" aria-label="背景色のプリセット">
              <button type="button" onClick={() => setBackground(hexField(white))}>白</button>
              <button type="button" onClick={() => setBackground(hexField(black))}>黒</button>
            </div>
          </div>
          <div className="field">
            <label htmlFor="target">目標レベル</label>
            <select id="target" value={target} onChange={(event) => setTarget(Number(event.currentTarget.value))}>
              {targets.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </section>

        <section className="panel" aria-labelledby="palette-title">
          <h2 id="palette-title">パレット</h2>
          <form className="add-color" onSubmit={addColor}>
            <ColorField id="new-color" label="追加する色" field={newColor} onChange={setNewColor} />
            <button className="add-button" type="submit" disabled={!normalizeHex(newColor.draft)}>色を追加</button>
          </form>

          {colors.length === 0 ? (
            <div className="empty-palette"><p>色はまだありません。</p></div>
          ) : (
            <ul className="palette-list" aria-label="パレットの判定結果">
              {colors.map((color, index) => {
                const ratio = contrastRatio(color.repaired ?? color.hex, background.hex);
                const passes = ratio >= target;
                const rounded = ratio.toFixed(2);
                const displayedRatio = !passes && Number(rounded) >= target
                  ? `< ${target.toFixed(2)}`
                  : rounded;
                const repairedCss = color.repaired && oklchCss(color.repaired);

                return (
                  <li className="palette-row" key={color.id}>
                    <div className="palette-color">
                      <ColorField
                        id={`color-${color.id}`}
                        label={`色 ${index + 1}${color.repaired ? '（元の色）' : ''}`}
                        field={color}
                        onChange={(field) => updateColor(color.id, (current) => (
                          field.hex === current.hex
                            ? { ...current, ...field }
                            : { id: current.id, ...field }
                        ))}
                      />
                      {repairedCss && (
                        <>
                          <span className="compare-arrow" aria-hidden="true">→</span>
                          <div className="repaired-color">
                            <span>直した色</span>
                            <span className="swatch" style={{ backgroundColor: repairedCss }} title={repairedCss} />
                          </div>
                        </>
                      )}
                    </div>
                    <div className="palette-controls">
                      <p className="contrast-result" aria-live="polite" aria-atomic="true">
                        <span className="ratio">{displayedRatio}:1</span>
                        <strong className={passes ? 'pass' : 'fail'}>{passes ? '合格' : '不合格'}</strong>
                      </p>
                      <div className="button-row">
                        <button
                          type="button"
                          disabled={passes || !normalizeHex(color.draft) || !normalizeHex(background.draft)}
                          onClick={() => repairColor(color.id)}
                        >
                          修理
                        </button>
                        {color.repaired && (
                          <button type="button" onClick={() => updateColor(color.id, () => ({
                            id: color.id, ...hexField(color.hex),
                          }))}>
                            元に戻す
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`色 ${index + 1}を削除`}
                          onClick={() => setColors((current) => current.filter(({ id }) => id !== color.id))}
                        >
                          削除
                        </button>
                      </div>
                    </div>
                    <p className="repair-message" role="status">
                      {color.repairFailed && 'この色味では届きません。背景色を変えるか、色の役割を変えてください。'}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="actions" aria-label="一括操作">
          <button className="repair" type="button" disabled>
            不合格を全部直す
          </button>
        </section>

        <section className="panel" aria-labelledby="export-title">
          <h2 id="export-title">書き出し</h2>
          <div className="export-formats" role="group" aria-label="書き出し形式">
            <button type="button" disabled>CSS変数</button>
            <button type="button" disabled>Tailwind v4</button>
            <button type="button" disabled>Tailwind v3</button>
          </div>
          <p className="muted">パレットに色があると、ここにコードが並びます。</p>
        </section>

        <section className="notes" aria-labelledby="notes-title">
          <h2 id="notes-title">色の見やすさについて</h2>
          <p>背景と文字の明るさが近いほど、文字は読みにくくなります。色を直すときは、色味を保ちながら明るさを調整します。</p>
        </section>
      </main>
    </>
  );
}
