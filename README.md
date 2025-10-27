# YouTube 年度別再生リスト自動振り分けツール

YouTube チャンネル内の動画を年度（例：ミニバス2021, ミニバス2022 …）で整理し、それぞれ専用の再生リストを作成・更新するための CLI ツール。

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

### 全動画を年度別に振り分け（未実装）

```bash
npm run backfill
# または
node index.js backfill
```

### ドライラン実行（未実装）

```bash
node index.js backfill --dry-run
```

### 直近N件を同期（未実装）

```bash
node index.js sync 50
```

## ファイル構成

```
youtube-fiscal-channel/
├── .env                    # 環境変数（gitignore）
├── .env.example            # 環境変数のテンプレート
├── credentials.json        # OAuth認証情報（gitignore）
├── token.json              # 認証トークン（gitignore）
├── package.json
├── index.js                # CLIエントリーポイント
├── lib/
│   ├── auth.js            # OAuth認証とトークン管理
│   ├── youtube.js         # YouTube API ラッパー
│   ├── playlist.js        # 再生リスト管理（未実装）
│   ├── batch.js           # バッチ処理（未実装）
│   └── utils.js           # ユーティリティ（未実装）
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
- [ ] 年度判定ロジック
- [ ] 再生リスト管理
- [ ] バッチ処理
- [ ] ドライラン対応

## ライセンス

MIT

## 作者

Fumiki Takahashi <info@takahashifumiki.com>
