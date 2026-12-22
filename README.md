# Amadeus Synthesis

有機合成実験の記録支援アプリ。Amadeus（論文執筆支援）の姉妹版。

- 公開URL：https://takumi-phi.github.io/amadeus-synthesis/
- 構想：Notion「Amadeus Synthesis（仮称）｜有機合成実験の記録支援アプリ構想」

## 機能

| 画面 | 内容 |
| --- | --- |
| 上のタブ | BOARD・RUN・ROUTE・MEMO にメニューを経由せず移る（Alt+1〜4、Alt+0 でメニュー） |
| 実験バー | 複数の実験を並行して進める。上のチップで切り替え、`+ NEW` で追加、`⋯` で名前変更・複製・削除。タイマー・工程・メモは実験ごとに独立し、表示していない実験の時間切れも音と通知で知らせる |
| BOARD | 全実験をカードで横に並べて一覧。残り時間の輪、今と次の工程、進み具合、残り目安と終了予定。その場で START/PAUSE・COMPLETE、OPEN でその実験の RUN へ（メニューか実験バーの ▦ から） |
| RUN | カウントダウンタイマー、`+ STEP` で工程を追加（今の工程の次／ルートの最後、候補から選ぶと時間も入る）、現在時刻（秒まで）と終了予定、次工程、現在地の階層表示、進捗 |
| ROUTE | CARDS（既定）：段階ごとに Phase を横に並べ、工程をカードで置く。カードをタップして編集シート（時間チップ、↑↓、隣の Phase へ、複製、削除）、⋮⋮ をつかんでドラッグで移動。LIST：タップで段階・Phase・工程を追加、名前と時間をその場で編集、↑↓（段階をまたいで移動）・複製・削除・UNDO、APPLYで進行中の工程を保ったまま適用。TEXT：字下げで書く（`| 30` の行が30分の工程）。最初は空で、工程名は候補から選べる。`->` `;c` `;u` `;d` `;x` の置き換えは ROUTE のどの欄でも使える。注意・メモ：工程はカードの ⚠ NOTE、段階・Phase・ルートは ⋯ → !（TEXT では `! ` で始まる行を1段深く書く）。RUN・NEXT・BOARD に出る |
| MEMO | 英文メモ。定型文（`//略語`＋空白で展開、選択範囲から登録）、→←↑↓℃ボタン、`->` `;c` などの置き換え、綴りの確認、ELNへのコピー |
| CONFIG | 置き換え・自動記録・音・起動演出の切り替え、辞書、バックアップと復元 |

US配列・入力モードENGのまま記録を完結できることが設計方針。

## 構成

- `index.html` 1枚（HTML/CSS/JavaScript、ビルドなし、外部ライブラリなし、外部通信なし）
- 保存はブラウザ内（localStorage）。端末間の同期はしない。CONFIG の COPY BACKUP で写しを取る
- 試験：`node tests/smoke.js`（Playwright・Chromium）。GitHub Actions でも実行。公開版に対しては `URL=https://takumi-phi.github.io/amadeus-synthesis/ node tests/smoke.js`
