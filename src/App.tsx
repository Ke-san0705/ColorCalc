import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { contrastRatio, normalizeHex, oklchCss, shouldWarnAboutDarkenedYellow } from './contrast';
import {
  canRepair, parsePalette, repairPaletteColor, updateContrastSettings,
  type HexField, type PaletteColor, type PaletteState,
} from './palette';
import { loadPalette, savePalette } from './palette-storage';
import { PaletteExport } from './PaletteExport';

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
  const [palette, setPalette] = useState<PaletteState>(() => loadPalette({
    background: hexField(white),
    target: targets[0].value,
    colors: [],
  }, targets.map(({ value }) => value)));
  const { background, target, colors } = palette;
  const [restoredRepairs] = useState(() => new Set(colors.map(({ repaired }) => repaired)));
  const [newColor, setNewColor] = useState(() => hexField(initialColor));
  const nextId = useRef(Math.max(0, ...colors.map(({ id }) => id)) + 1);
  const [bulkInput, setBulkInput] = useState('');
  const [bulkNotice, setBulkNotice] = useState<{ added: number; invalid: string[] }>();
  const [lastRepair, setLastRepair] = useState<Map<number, { before: PaletteColor; after: PaletteColor }>>();

  useEffect(() => savePalette(palette), [palette]);

  function setBackground(field: HexField) {
    if (field.hex !== background.hex) setLastRepair(undefined);
    setPalette((current) => updateContrastSettings(current, { background: field }));
  }

  function setTarget(target: number) {
    setLastRepair(undefined);
    setPalette((current) => updateContrastSettings(current, { target }));
  }

  function setColors(update: (colors: PaletteColor[]) => PaletteColor[]) {
    setPalette((current) => ({ ...current, colors: update(current.colors) }));
  }

  function addColor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!normalizeHex(newColor.draft)) return;
    appendColors([newColor.hex]);
  }

  function appendColors(hexes: string[]) {
    const added = hexes.map((hex) => ({ ...hexField(hex), id: nextId.current++ }));
    if (added.length) setColors((current) => [...current, ...added]);
  }

  function addBulkColors(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { colors, invalid } = parsePalette(bulkInput);
    appendColors(colors);
    setBulkNotice({ added: colors.length, invalid });
    setBulkInput(invalid.join('\n'));
  }

  function updateColor(id: number, update: (color: PaletteColor, state: PaletteState) => PaletteColor) {
    setPalette((current) => ({
      ...current,
      colors: current.colors.map((color) => color.id === id ? update(color, current) : color),
    }));
  }

  function repairAll() {
    const changes = new Map<number, { before: PaletteColor; after: PaletteColor }>();
    const repaired = colors.map((color) => {
      if (!canRepair(color, palette)) return color;
      const after = repairPaletteColor(color, palette);
      if (after !== color) changes.set(color.id, { before: color, after });
      return after;
    });
    if (changes.size) {
      setPalette({ ...palette, colors: repaired });
      setLastRepair(changes);
    }
  }

  function restoreColor(color: PaletteColor): PaletteColor {
    const change = lastRepair?.get(color.id);
    if (!change || color.hex !== change.after.hex || color.repaired !== change.after.repaired
      || color.repairFailed !== change.after.repairFailed) return color;
    return { ...change.before, draft: color.draft };
  }

  function undoRepairAll() {
    setColors((current) => current.map(restoreColor));
    setLastRepair(undefined);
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

          <form className="field" onSubmit={addBulkColors}>
            <label htmlFor="bulk-colors">まとめて追加</label>
            <p className="muted field-hint" id="bulk-hint">HEX をカンマまたは改行で区切って貼り付けてください。</p>
            <textarea
              id="bulk-colors"
              aria-describedby="bulk-hint"
              rows={3}
              value={bulkInput}
              spellCheck={false}
              onChange={(event) => {
                setBulkInput(event.currentTarget.value);
                setBulkNotice(undefined);
              }}
            />
            <button className="fit-button" type="submit" disabled={!bulkInput.trim()}>まとめて追加</button>
            <div role="status" className="field-hint bulk-notice">
              {bulkNotice && <p>{bulkNotice.added} 色を追加しました。</p>}
              {!!bulkNotice?.invalid.length && (
                <p className="field-error">追加できなかった値（{bulkNotice.invalid.length} 件） {bulkNotice.invalid.join('、')}</p>
              )}
            </div>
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
                const warnAboutColor = color.repaired && shouldWarnAboutDarkenedYellow(color.hex, color.repaired);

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
                            <span
                              className={restoredRepairs.has(color.repaired) ? 'swatch' : 'swatch repair-transition'}
                              style={{ backgroundColor: repairedCss, '--original-color': color.hex } as CSSProperties}
                              title={repairedCss}
                            />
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
                          disabled={!canRepair(color, palette)}
                          onClick={() => updateColor(color.id, repairPaletteColor)}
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
                      {warnAboutColor && '黄色系の色は、大きく暗くすると茶色やオリーブ色に見えることがあります。'}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="actions" aria-label="一括操作">
          {colors.some((color) => restoreColor(color) !== color) && (
            <button type="button" onClick={undoRepairAll}>一括修理を元に戻す</button>
          )}
          <button className="repair" type="button" disabled={!colors.some((color) => canRepair(color, palette))} onClick={repairAll}>
            不合格を全部直す
          </button>
        </section>

        <PaletteExport colors={colors} />

        <details className="notes">
          <summary>色の見やすさについて</summary>
          <p>背景と文字の明るさの差をコントラスト比で表します。比が大きいほど見分けやすくなります。目安は通常の文字で 4.5:1、大きな文字で 3:1、より読みやすさを重視する場合は 7:1 です。</p>
          <p>修理では色相と鮮やかさを保ち、選んだ基準に届くまで明るさだけを変えます。</p>
        </details>
      </main>
    </>
  );
}
