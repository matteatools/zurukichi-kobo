# ズル吉工房 — サイトのアップロード用

GitHub Pages で公開する静的サイトです。このフォルダーの `index.html` がサイトのトップページです。

## 今回の更新（2026-12-07）

- さっとノートのB4・400字原稿用紙を、市販品を参考に10mm角・行間4.5mmへ変更。記入欄を300×200mmに広げました。
- 200字原稿用紙にも4.5mmの行間を追加。A4でも10mm角・20字×10行を保ちます。
- 寸法の出典をアプリ内と同梱READMEに記載。マスの選択と文字の配置にも行間を反映しています。
- Web版と `downloads/satto-note-offline.zip` を一緒にアップロードしてください。

## 前回の更新（2026-12-04）

- タイマーの「途中のお知らせ」は、「×」を押した時点で削除を保存します。「適用」を押さずに閉じても復活しません。
- 削除は計時中のお知らせにもすぐに反映します。他の行の未保存の編集は勝手に保存しません。
- 追加・変更は引き続き「適用」で保存します。保存せずに閉じるときは確認を表示します。
- 削除の保存に失敗した場合は行を残して知らせます。
- Web版と `downloads/timer-offline.html` を更新済みです。両方を一緒にアップロードしてください。

## 前回の更新（2026-12-03）

- トップに「さっとルーレット」を追加。ルーレット・ビンゴとダウンロード版への入口を掲載。
- アプリ本体の画面、タブ名、ノート見本、投影画面、配布ファイルから「ズル吉」の表記を削除。
- アプリ名を「タイマー」「ぴったりプリント」「さっとノート」「さっとチーム」「さっとルーレット」に統一。
- 工房のトップ・紹介ページにはサイト名「ズル吉工房」を引き続き使用。
- プリント用ライブラリを `pittari-print/vendor/pdfjs/` に集約。重複していた `previous-prototype/` は削除。
- 5つのダウンロード版を、同じコマンドで本体から再生成できるように整理。

アプリのURLと保存データ用の内部キーは維持しています。`satto-pair/` は「さっとチーム」の既存URLです。
`keisan/`（計算プリント）も保持しています。今回、トップへの掲載は追加していません。

## アップロードするには

このフォルダーは既存の GitHub リポジトリの作業フォルダーです。ローカルでの準備後、GitHub Desktop で変更内容を確認し、**追加・変更・削除をまとめてコミットして Push origin** してください。
GitHub Pages の公開元は従来の `main` / リポジトリ直下を使います。

今回はこちらからコミット・プッシュしていません。公開サイトへの反映はアップロード後です。

ブラウザーから手動アップロードする場合も、このフォルダーの中身をリポジトリ直下に配置します。
新しいファイルの上書きだけでは削除が反映されないため、次の旧ファイル・旧フォルダーも公開元から削除してください。

- `pittari-print/previous-prototype/`
- `downloads/zurukichi-timer-offline.html`
- `downloads/zurukichi-pittari-print-offline.zip`
- `downloads/zurukichi-satto-note-offline.zip`
- `downloads/zurukichi-satto-team-offline.zip`

ダウンロード版のファイル名が変わりました。トップと紹介ページのリンクは更新済みです。
旧ダウンロードURLを別の場所で案内している場合は、新しいURLに差し替えてください。
以前ダウンロードしたコピーは自動更新されないため、新しい版を保存し直してください。

## フォルダーの役割

| 場所 | 内容 |
| --- | --- |
| `index.html` | アプリ一覧 |
| `assets/` | 工房サイト共通の画像・デザイン |
| `timer/`・`timer-intro/` | タイマー本体・紹介 |
| `pittari-print/`・`pittari-print-intro/` | ぴったりプリント本体・紹介 |
| `satto-note/` | さっとノート・ノート見本 |
| `satto-pair/` | さっとチーム・結果表示 |
| `satto-roulette/` | さっとルーレット・ビンゴ |
| `keisan/` | 計算プリント（既存ファイルを保持） |
| `downloads/` | サイトから配布する最新版のHTML・ZIP |
| `scripts/` | 配布ファイルの再生成スクリプト |
| `AUDIO-CREDITS.md` | タイマー音源の出典 |
| `.local/` | ローカル確認用。Git・アップロードの対象外 |

`.git/` はリポジトリの管理情報です。削除したり、ブラウザーでアップロードしたりしないでください。
各アプリ内の `tests/` は動作確認用で、配布ZIPには含めません。

## ダウンロード版

| アプリ | 配布ファイル | 保存後に開くもの |
| --- | --- | --- |
| タイマー | `downloads/timer-offline.html` | HTMLをそのまま開く |
| ぴったりプリント | `downloads/pittari-print-offline.zip` | 展開後の `pittari-print/index.html` |
| さっとノート | `downloads/satto-note-offline.zip` | 展開後の `satto-note/index.html` |
| さっとチーム | `downloads/satto-team-offline.zip` | 展開後の `satto-pair/index.html` |
| さっとルーレット | `downloads/satto-roulette-offline.zip` | 展開後の `satto-roulette/index.html` |

PCのChrome・Edge向けです。ZIPは「すべて展開」し、フォルダーごと保管してください。
Web版とダウンロード版の設定は共有されません。ファイルの移動・ブラウザーの変更・保存制限で設定を引き継げない場合があります。
ノート用フォント、PDF用ライブラリとライセンス、タイマーの音・投影画面を同梱しています。

## アプリを変更したら

Node.js と PowerShell を使い、このフォルダーで次を実行します。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-downloads.ps1
```

このコマンドの実行時だけスクリプトを許可し、端末の実行ポリシーは変更しません。
5つのダウンロード版を再生成し、旧名の4ファイルを削除します。
配布対象を限定し、テスト・作業ファイル・利用者の保存データは含めません。
Web版の変更と `downloads/` の更新を一緒にアップロードしてください。

既存の自動テストは次で実行できます。

```powershell
node --test timer/tests/*.test.mjs satto-pair/tests/*.test.js satto-note/tests/*.test.js
```

アップロード後は、トップから各アプリを開き、ダウンロード版も保存して確認してください。
タイマーはスタート・ストップ・投影、プリントは画像・PDFの読み込み、ノートは用紙・見本、チームは人数指定、ルーレットは抽選・ビンゴを確認します。
