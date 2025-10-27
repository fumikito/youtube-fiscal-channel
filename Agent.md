**このファイルの目的:** YouTube Data API を利用して、動画を年度ごとに再生リストへ自動振り分けするための設計書。

---

## 1. 概要

YouTube チャンネル内の動画を年度（例：ミニバス2021, ミニバス2022 …）で整理し、
それぞれ専用の再生リストを作成・更新するための CLI ツール。
一度のバッチ実行で全動画を分類可能。

- 言語：Node.js（v18以上）
- API：YouTube Data API v3
- 認証：OAuth 2.0（トークン再利用方式）
- 公開範囲：限定公開（unlisted）

---

## 2. 実装計画（API要件編）

### 🔑 必要なAPI機能

| No | 機能 | 概要 |
|----|------|------|
| 1 | 認証 | OAuth 2.0 認証を行い、トークンを保存・再利用する |
| 2 | チャンネルの動画リスト取得 | アップロード動画一覧を取得し、年度を判定 |
| 3 | 再生リストへの動画追加 | 指定の再生リストに動画を追加（重複はスキップ） |
| 4 | 再生リスト一覧の取得・作成 | 年度別の再生リストを検索し、なければ新規作成 |
| 5 | バッチ処理 | 2〜4を組み合わせて年度ごとに振り分け（ドライラン対応） |

---

### 📘 使用エンドポイント
- `channels.list`
- `playlistItems.list`
- `playlists.list`
- `playlists.insert`
- `playlistItems.insert`

---

### ⚙️ スコープ

https://www.googleapis.com/auth/youtube

---

### 🧮 年度判定ロジック
- `publishedAt` から年度を算出。
- `.env` の `FISCAL_START_MONTH`（例：4）を基準に、  
  4月〜翌年3月を同一年度とみなす。
- 例：2024年3月 → 2023年度に分類。

---

### 🧰 ドライラン対応
`--dry-run` オプションを指定すると実際の挿入を行わず、  
予定される操作内容をコンソール出力する。

---

## 3. 実装設計（CLI構造・運用編）

### 📁 ディレクトリ構成

```
yt-fiscal-playlists/
├─ .env
├─ credentials.json
├─ token.json
├─ index.js
├─ lib/
│  ├─ auth.js
│  ├─ youtube.js
│  ├─ playlist.js
│  ├─ batch.js
│  └─ utils.js
└─ README.md
```

---

### ⚙️ 設定ファイル

**`.env`**

```
CHANNEL_ID=UCxxxxxxxxxxxx
FISCAL_START_MONTH=4
PLAYLIST_NAME_TEMPLATE=ミニバス {year}
PLAYLIST_PRIVACY_STATUS=unlisted
```

**`.gitignore`**

```
token.json
credentials.json
.env
```

---

### 🧩 モジュール概要

| ファイル | 役割 |
|-----------|------|
| `auth.js` | OAuth 認証とトークン管理 |
| `youtube.js` | YouTube API の各種呼び出しラッパー |
| `playlist.js` | 年度別プレイリストの管理と年度算出 |
| `batch.js` | バッチ処理本体、ドライラン対応 |
| `index.js` | CLI エントリーポイント |

---

### 🧠 コマンド仕様

| コマンド | 概要 |
|-----------|------|
| `node index.js auth` | 初回認証を行い `token.json` を保存 |
| `node index.js backfill` | 全動画を年度ごとに分類 |
| `node index.js backfill --dry-run` | シミュレーション実行 |
| `node index.js sync 50` | 直近50件のみ同期 |

---

### 🧪 実行手順

1. `.env` と `credentials.json` をセットアップ  
2. 初回：`node index.js auth` → ブラウザで許可  
3. 本番：`node index.js backfill`  
4. 成果物：年度別再生リスト（限定公開）

---

### 📋 ログ出力例

[INFO] 取得件数: 120
[SKIP] ミニバス 2024 に既存: abc123
[ADD]  ミニバス 2023 に追加: xyz789
[DONE] processed=120 inserted=55 skipped=65

---

### 🔒 セキュリティ方針
- `token.json` はリポジトリに含めない
- 実行環境はローカルまたは社内限定
- 公開範囲は常に `unlisted`
- トークン漏洩時は即削除・再認可

---

### 🧭 今後の拡張案
- タグ／タイトルでの自動分類（例：`#U12`）
- チーム別・大会別再生リスト
- 定期同期（GAS / Cloud Run）
- 実行ログのSlack通知


---

## ⚙️ 初回セットアップ方法

### 1. Google Cloud Console で OAuth クライアントを作成

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) にアクセス  
   （アプリを作成するGoogle Workspace アカウントでログイン）
2. プロジェクトを選択または新規作成（例：`yt-fiscal-playlists`）
3. 「APIとサービス」→「有効なAPI」→ **YouTube Data API v3** を有効化
4. 「認証情報」→「認証情報を作成」→「OAuth クライアントID」
5. アプリの種類として **デスクトップアプリ** を選択
6. 発行された情報をダウンロードし、`credentials.json` として保存  
   ```json
   {
     "installed": {
       "client_id": "xxxx.apps.googleusercontent.com",
       "project_id": "yt-fiscal-playlists",
       "auth_uri": "https://accounts.google.com/o/oauth2/auth",
       "token_uri": "https://oauth2.googleapis.com/token",
       "client_secret": "XXXXXXX",
       "redirect_uris": ["http://localhost:3000/oauth2callback"]
     }
   }
   ```

---


### 2. Node.js CLI で認証を実行

1. `.env` を設定
   ```
   CHANNEL_ID=UCxxxxxxxxxxxx
   FISCAL_START_MONTH=4
   PLAYLIST_NAME_TEMPLATE=ミニバス {year}
   PLAYLIST_PRIVACY_STATUS=unlisted
   ```
2. 依存をインストール
   ```bash
   npm install googleapis dotenv
   ```
3. 初回認証を実行
   ```bash
   node index.js auth
   ```
   → ブラウザが開き、Google アカウント選択画面が表示されるので
   Googleアカウント でログインし、YouTubeアクセスを許可します。
4. 認証成功後、token.json が生成されます。
   以降はこのトークンを再利用するため、再認可は不要です。

---

### 3. バッチ処理を実行

- 全動画を年度別に分類：
  ```bash
  node index.js backfill
  ```
- ドライラン（実際の登録なしで確認）：
  ```bash
  node index.js backfill --dry-run
  ``
- 直近N件だけ同期：
  ```bash
  node index.js sync 50
  ```


---

### 4. 注意事項
- token.json と credentials.json は必ず .gitignore に追加してください。
- トークンが漏洩した場合、そのアカウントのYouTube操作権限が奪われます。
- 認証に使用するのはGCPで作成したOAuthクライアント（特定のドメイン）、ただし ログインは YouTubeにアクセス権のあるアカウント（`example@gmail.com`）で行います。
  → この組み合わせにより、チャンネル操作権限が委譲されます。

---

### 5. トラブルシューティング

| 症状 | 原因 | 対応 |
| ---- | ---- | ---- |
| ブラウザで「権限がありません」 | YouTube Data API v3 が有効化されていない | GCPのAPI設定を確認 |
| 認可画面にスコープが出ない | scope 設定が https://www.googleapis.com/auth/youtube になっていない | スクリプトの認証範囲を修正 |
| invalid_grant エラー | トークン破損または再認可が必要 | token.json を削除して再実行 |

---

© 2025 [hametuha.co.jp](https://hametuha.co.jp)
