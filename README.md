# ズル吉工房 — サイトのアップロード用

GitHub Pages で公開する静的サイトです。このフォルダーの `index.html` がサイトのトップページです。

## 今回の更新（2026-12-09）

- 音楽編集アプリ「おとデッキ」をトップと紹介ページに追加。曲を切る・つなぐ・繰り返す編集、WAV・MP3保存、Web版限定の歌声分離を案内しています。
- `downloads/oto-deck-windows.exe` と `downloads/oto-deck-offline.zip` を新規作成。おとデッキの既存アイコンを使い、まとめ版にも追加しました。
- `oto-deck/separate/` のモデル・実行ライブラリ・ライセンスをそのまま保持。分離モデル4分割分のサイズとSHA-256を確認しています。歌声分離はWeb版のみで、ダウンロード版に大きなモデルは含めません。
- タイマー・プリンター・ノート・チーム・ルーレットの専用アイコンを作成。Web版と配布版のタブにも表示します。
- 6アプリを1つの「ズル吉工房」フォルダーにまとめたZIPを用意。トップページからダウンロードできます。
- Windows版は専用アイコンを組み込んだEXEです。保存した時点でアイコンが付き、そのままダブルクリックで開けます。
- まとめ版ZIPは、展開した「ズル吉工房」フォルダーに6つのEXEが並びます。利用者によるアイコン作成やショートカットの設定は不要です。
- 各EXEはオフライン機能に必要なデータを同梱。単独で持ち運べます。起動時に内部データを自動準備し、EdgeまたはChromeで開きます。
- Windows版には配布元の電子署名がありません。Windowsの警告や学校の端末制限で実行できない場合は、従来のWeb版・HTML版を利用できます。Chromebook・MacではEXEは使えません。

## 前回の更新（2026-12-07）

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

おとデッキ追加では、`oto-deck/`・`oto-deck-intro/`・`assets/app-icons/audio.svg`・`assets/app-icons/audio.ico` と、トップ・共通CSS・`downloads/` の変更をまとめて反映してください。GitHub Desktopでは表示される変更一式を対象にすれば、再生成用のスクリプトも含めて同期できます。
`oto-deck/separate/` は約81MBあります。`kim-0`〜`kim-3`、WASM、JSモジュール、クレジット・ライセンスを省かずアップロードしてください。GitHub PagesのHTTPS上で歌声分離を使います。
持ち込まれた旧 `oto-deck/otodeck-offline.zip` は `.local/imports/` に退避し、最新版の配布先を `downloads/` に統一しました。`.local/` はアップロード不要です。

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
| `oto-deck/`・`oto-deck-intro/` | おとデッキ本体・紹介。`separate/` はWeb版の歌声分離に必要 |
| `keisan/` | 計算プリント（既存ファイルを保持） |
| `downloads/` | サイトから配布する最新版のEXE・HTML・ZIP |
| `scripts/` | 配布ファイル・アイコンの再生成と検証 |
| `offline/` | Windows版の起動処理・アプリ定義・実行権限の定義 |
| `assets/app-icons/` | 各アプリのSVG・ICOアイコン |
| `AUDIO-CREDITS.md` | タイマー音源の出典 |
| `.local/` | ローカル確認用。Git・アップロードの対象外 |

`.git/` はリポジトリの管理情報です。削除したり、ブラウザーでアップロードしたりしないでください。
各アプリ内の `tests/` は動作確認用で、配布ZIPには含めません。

## ダウンロード版

| アプリ | 配布ファイル | 保存後に開くもの |
| --- | --- | --- |
| Windows版6アプリ一式 | `downloads/zurukichi-kobo-offline.zip` | 展開した「ズル吉工房」内の各EXE |
| タイマー | `downloads/timer-windows.exe` | サイトから保存すると「タイマー.exe」 |
| ぴったりプリント | `downloads/pittari-print-windows.exe` | サイトから保存すると「ぴったりプリント.exe」 |
| さっとノート | `downloads/satto-note-windows.exe` | サイトから保存すると「さっとノート.exe」 |
| さっとチーム | `downloads/satto-team-windows.exe` | サイトから保存すると「さっとチーム.exe」 |
| さっとルーレット | `downloads/satto-roulette-windows.exe` | サイトから保存すると「さっとルーレット.exe」 |
| おとデッキ | `downloads/oto-deck-windows.exe` | サイトから保存すると「おとデッキ.exe」 |
| タイマー（HTML版） | `downloads/timer-offline.html` | HTMLをそのまま開く |
| ぴったりプリント（HTML版） | `downloads/pittari-print-offline.zip` | 展開後の `pittari-print/index.html` |
| さっとノート（HTML版） | `downloads/satto-note-offline.zip` | 展開後の `satto-note/index.html` |
| さっとチーム（HTML版） | `downloads/satto-team-offline.zip` | 展開後の `satto-pair/index.html` |
| さっとルーレット（HTML版） | `downloads/satto-roulette-offline.zip` | 展開後の `satto-roulette/index.html` |
| おとデッキ（HTML版） | `downloads/oto-deck-offline.zip` | 展開後の `oto-deck/index.html`。歌声分離はWeb版限定 |

PCのChrome・Edge向けです。Windows版EXEは.NET Framework 4.5以降があるWindows向けです。ZIPは「すべて展開」してください。HTML版はフォルダーごと保管します。旧リンク互換用の `timer-offline.zip` にはタイマーのHTMLを同梱しています。
Windows版は `%LOCALAPPDATA%\ZurukichiKobo\Apps\<アプリID>` に内部データを自動展開し、変更があるファイルだけを更新します。EXEの保存場所を変えてもこの場所は変わりません。インストーラー・管理者権限・関連付け変更・外部からのコード取得は不要です。
Web版・HTML版・Windows版の設定は自動移行しません。ブラウザーの変更や保存制限で設定を引き継げない場合があります。
ノート用フォント、PDF用ライブラリとライセンス、タイマーの音・投影画面、おとデッキのMP3ライブラリ・ソース・ライセンスを同梱しています。

## アプリを変更したら

Windows上のNode.js・Windows PowerShell・.NET FrameworkのC#コンパイラーを使い、このフォルダーで次を実行します。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-downloads.ps1
```

このコマンドの実行時だけスクリプトを許可し、端末の実行ポリシーは変更しません。
6つのEXE、7つのZIP（HTML版6つ・Windowsまとめ版）、タイマー単体HTMLを再生成し、旧名の4ファイルを削除します。ビルドの中間ファイルはアップロード対象外の `.local/windows-build/` に置きます。
アイコンの形は `scripts/app-icons.json`、アプリ名や説明は `offline/apps.json` で管理します。
配布対象を限定し、テスト・作業ファイル・利用者の保存データは含めません。
Web版の変更と `downloads/` の更新を一緒にアップロードしてください。

Windows版の組み込みアイコン・同梱データ・自動展開・再起動時の更新・ブラウザー起動先・まとめ版の内容を確認するには：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-downloads.ps1
```

既存の自動テストは次で実行できます。

```powershell
node --test timer/tests/*.test.mjs satto-pair/tests/*.test.js satto-note/tests/*.test.js
```

アップロード後は、トップから各アプリを開き、ダウンロード版も保存して確認してください。
タイマーはスタート・ストップ・投影、プリントは画像・PDFの読み込み、ノートは用紙・見本、チームは人数指定、ルーレットは抽選・ビンゴを確認します。
おとデッキは音源の読み込み・編集・WAV/MP3保存、Web版では「歌声を分ける」のおためしを確認してください。

### 今回の確認範囲

- トップ→紹介ページ→おとデッキ編集画面の遷移と表示、起動時のJavaScriptエラーなしを確認。
- 6アプリのEXEアイコン・同梱ファイル・自動展開・更新、まとめ版ZIPと個別版の一致、ダウンロードリンクを確認。
- おとデッキの編集範囲・繰り返し・曲間の無音・速さ変更・WAVヘッダー・MP3エンコードをプログラムから確認。分離モデルのSHA-256とWASMの形式も確認。
- 既存の自動テスト62件はすべて成功。
- おとデッキの画面でWAVを読み込み、2秒の音源の0.25〜1.25秒を切り取ってWAV・MP3を保存。WAVは44.1kHz・16bit・ステレオ・1秒で、元音源の該当部分とサンプル単位で一致。MP3は192kbpsで、アプリへの再読み込みと再生も成功しました。
- 合成音声に伴奏を重ねた14秒のテスト音源で、Web版の「12秒のおためし」「曲全体」の両方の分離完了を確認。おためし結果の伴奏・声をそれぞれWAVで保存し、長さ12秒・非無音・元の混合音との整合を確認しました。伴奏側の声は抑えられ、声側に声が残りました。実際の歌入り楽曲すべてでの分離品質を保証する確認ではありません。
- 上記の実操作でJavaScriptエラーは発生しませんでした。今回の確認環境では分離に数分かかりました。確認用ファイル・数値記録はアップロード対象外の `.local/audio-check/` に保存しています。
