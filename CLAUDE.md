# Amadeus Synthesis 開発メモ（エージェント向け）

- 構想の正本は Notion「Amadeus Synthesis（仮称）｜有機合成実験の記録支援アプリ構想」。画面と機能の一覧は README。
- `index.html` 1枚。ビルドなし・外部ライブラリなし（数式の KaTeX を除く）・外部通信なし。CSP を緩めない。
- US配列・入力モードENGのまま記録を完結できることを崩さない。
- 保存はブラウザ内（localStorage）だけ。保存の形を変えるときは、古い保存内容とバックアップが読めることを試験で確かめる。
- 実験の実データ、職場・個人の情報をコミットしない。試験データは架空のものだけにする。
- 変更したら `node tests/smoke.js` を通す。入力欄16px以上・ボタン44px以上・横はみ出しなしを保つ。
- 版を上げるときは、CONFIG の版の表示と `CHANGELOG.md` を一緒に直す（ずれると試験が落ちる）。
- 画面の明るさは `index.html` 冒頭のスクリプト（ほかのアプリの `js/theme.js` と同じ中身）が `<html data-tone>` に入れる。明るい表示の色は `:root[data-tone=light]` に集める。色を直に書かず、`var(--名前,暗い表示の色)` で書く。直すときは全アプリをそろえる。
- 時計・ニキシー管の数字・世界線は、`index.html` に写した共通部品（ほかのアプリの `js/nixie.js` と `css/nixie.css` と同じ中身）。直すときは全アプリをそろえる。
- US配列キーボードの置き換え（`amadeus.keys`）は、Synthesis と AOLS（`js/keys.js`）だけに入れている（2026-12-27 拓未の指定）。中身は同じなので、直すときは両方を直す。数式の部品にも全角と ¥ を受ける `norm` を足してあり、ほかのアプリの `js/math.js` とはそこだけ違う。試験は `node tests/keys.js`。
- 文章の中の数式は `index.html` に写した共通部品（ほかのアプリの `js/math.js`・`css/math.css`・`js/katex.min.js` と同じ中身）。KaTeX は数式の表示だけに使う外部ライブラリの例外（2026-12-27 拓未の依頼）。保存は LaTeX のまま。MathML で出し、CSP を変えない。数式を書ける欄は `<html data-math>` に挙げる。直すときは全アプリをそろえる。
