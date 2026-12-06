export function App() {
  return (
    <>
      <header className="page-header">
        <h1>色の電卓</h1>
        <p>背景に埋もれる色を、色味を保ったまま読みやすく。</p>
      </header>

      <main>
        <section className="panel settings" aria-label="判定の設定">
          <div className="field">
            <label htmlFor="background">背景色</label>
            <div className="color-field">
              <button className="swatch" type="button" aria-label="背景色の色見本" disabled />
              <input id="background" type="text" value="#FFFFFF" readOnly />
            </div>
          </div>
          <div className="field">
            <label htmlFor="target">目標レベル</label>
            <select id="target" defaultValue="aa" disabled>
              <option value="aa">AA 通常文字（4.5:1）</option>
              <option value="aa-large">AA 大きな文字（3:1）</option>
              <option value="aaa">AAA（7:1）</option>
            </select>
          </div>
        </section>

        <section className="panel" aria-labelledby="palette-title">
          <h2 id="palette-title">パレット</h2>
          <div className="empty-palette">
            <p>色はまだありません。</p>
          </div>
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
