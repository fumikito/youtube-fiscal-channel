# YouTube 年度別再生リスト自動振り分けツール

このツールは、YouTube チャンネルにアップロードされた動画を「年度別の再生リスト」（例：ミニバス2021, ミニバス2022 …）に自動で振り分ける CLI ツールです。

## 開発の経緯

子供が所属するミニバスクラブの動画を「限定公開の動画」かつ「限定公開の再生リスト」に登録して管理していましたが、7年の運用期間を経て、動画の件数が1,000件を超えました。
限定公開だと検索やフィルタリングが使えず、不便を感じることが増えてきたので、現実的な興味のレベル（例・子供が在籍していた年度）で分類するために作りました。

## このツールを使いたい方へ

### どんな人なら動かせる？

残念ながら、プログラミングの知識がない方が直接操作するのは難しいです。
以下のような方にお願いしてみてください：

- **お仕事でプログラミングをしている方**（Webエンジニア、システムエンジニアなど）
- **趣味でプログラミングをしている方**
- **ChatGPTやClaudeなどの生成AIを使い慣れている方**（このREADMEを読み込ませて相談できます）

具体的には、以下の知識があると安心です：

- コマンドライン（ターミナル）の基本操作
- Node.js のインストールと実行
- Google Cloud Console でのAPI設定

### 依頼するときの伝え方

> 「YouTubeの限定公開動画を年度ごとの再生リストに振り分けるツールがあります。
> GitHubに公開されているので、セットアップをお願いできませんか？
> 詳しい手順はREADMEに書いてあります。」

リポジトリURL: https://github.com/fumikito/youtube-fiscal-channel

### 作業の目安

- 初回セットアップ：1〜2時間程度（Google Cloudの設定含む）
- 日々の実行：1日1回コマンドを実行するだけ（Googleの制限で1日150件程度が限度になります）

## 必要要件

- Node.js v20 以上
- Google Cloud Console で作成した OAuth クライアント認証情報
- YouTube Data API v3 が有効化されたプロジェクト

## セットアップ

### 1. 依存パッケージのインストール

```bash
npm install
```

### 2. 環境変数の設定

`.env.example` を `.env` にコピーして、実際の値を設定してください。

```bash
cp .env.example .env
```

`.env` の内容:

```env
CHANNEL_ID=UCxxxxxxxxxxxx
FISCAL_START_MONTH=4
PLAYLIST_NAME_TEMPLATE=ミニバス {year}
PLAYLIST_PRIVACY_STATUS=unlisted
```

### 3. OAuth 認証情報の配置

Google Cloud Console から取得した `credentials.json` をプロジェクトルートに配置してください。

## 使い方

### 初回認証

```bash
npm run auth
# または
node index.js auth
```

ブラウザが自動的に開き、Google アカウントでログインして YouTube へのアクセスを許可してください。
認証成功後、`token.json` が生成されます。以降はこのトークンが自動的に使用されます。

### API 疎通確認

```bash
npm run test
# または
node index.js test
```

チャンネル情報と直近5件の動画情報を表示します。認証とAPIアクセスが正常に動作しているか確認できます。

### プレイリスト検証

```bash
node index.js verify-playlists
```

`playlist.json` に登録されたプレイリストIDがYouTube上に存在するか確認します。

### 振り分け状況の確認

```bash
node index.js check [件数] [オフセット]
# 例: 直近50件を確認
node index.js check 50
# 例: 100件目から50件を確認
node index.js check 50 100
```

動画が年度別プレイリストに振り分け済みかどうかを確認します（実際の追加は行いません）。

### 全動画を年度別に振り分け

```bash
node index.js backfill [件数] [オフセット]
# 例: 150件を処理
node index.js backfill 150
# 例: 100件目から150件を処理
node index.js backfill 150 100
```

### ドライラン実行

```bash
node index.js backfill 150 --dry-run
```

実際の追加は行わず、処理内容をプレビューします。

## APIクオータについて

YouTube Data API v3 には1日あたり10,000ユニットのクオータ制限があります。

| 操作 | 消費ユニット |
|------|-------------|
| playlistItems.list | 1 |
| playlistItems.insert | 50 |
| playlists.list | 1 |

`playlistItems.insert` が50ユニット消費するため、**1日あたり150件程度**の処理が安全な上限です。

- クオータはGoogle Cloudの**プロジェクト単位**で計算されます
- リセット時刻: UTC 0:00（日本時間 9:00）
- 超過すると `quotaExceeded` エラーが発生します

### 日次バッチ処理

`execution.log` に実行履歴を記録し、毎日150件ずつ処理を進めることを推奨します。

```
Total Videos: 1521

Time    Done    Error
2025-12-20 21:35:00+09:00  155  1
```

Claude Codeを使用している場合は、カスタムコマンド `/backfill-daily` で自動的に続きから実行できます。

## ファイル構成

```
youtube-fiscal-channel/
├── .env                    # 環境変数（gitignore）
├── .env.example            # 環境変数のテンプレート
├── credentials.json        # OAuth認証情報（gitignore）
├── token.json              # 認証トークン（gitignore）
├── playlist.json           # 年度→プレイリストIDのマッピング（gitignore）
├── execution.log           # 実行履歴（gitignore）
├── package.json
├── index.js                # CLIエントリーポイント
├── lib/
│   ├── auth.js            # OAuth認証とトークン管理
│   ├── youtube.js         # YouTube API ラッパー
│   └── utils.js           # ユーティリティ（年度計算など）
└── README.md
```

## セキュリティ

- `token.json` と `credentials.json` は絶対にリポジトリにコミットしないでください
- トークンが漏洩した場合、即座に Google Cloud Console から削除して再発行してください
- 再生リストの公開範囲は常に `unlisted`（限定公開）に設定されます

## トラブルシューティング

### `invalid_grant` エラー

トークンが破損または期限切れの可能性があります。`token.json` を削除して再認証してください。

```bash
rm token.json
npm run auth
```

### `CHANNEL_ID が設定されていません` エラー

`.env` ファイルが作成されていないか、`CHANNEL_ID` が設定されていません。
`.env.example` を参考に `.env` ファイルを作成してください。

## 実装状況

- [x] OAuth 認証
- [x] トークン管理
- [x] API 疎通確認
- [x] チャンネル情報取得
- [x] 動画一覧取得
- [x] 年度判定ロジック
- [x] 再生リスト管理
- [x] バッチ処理（backfill）
- [x] ドライラン対応
- [x] オフセット・件数指定

## ライセンス

MIT

## 作者

Fumiki Takahashi <info@takahashifumiki.com>
