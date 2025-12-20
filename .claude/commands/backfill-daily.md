# Daily Backfill Command

YouTube動画を年度別プレイリストに振り分けるデイリーバッチ処理を実行します。

## 実行手順

1. `execution.log` を読み込み、これまでの実行記録を確認する
2. Done列の合計値を計算し、次回のオフセットを決定する
3. `node index.js backfill 150 [offset]` を実行する（APIクオータ制限のため1日150件）
4. 実行結果を `execution.log` に追記する

## ログフォーマット

```
Total Videos: [総動画数]

Time    Done    Error
[ISO日時]  [処理件数] [エラー件数]
```

## 注意事項

- YouTube APIのクオータは1日10,000ユニット（UTC 0:00リセット、日本時間9:00）
- playlistItems.insertは1回50ユニット消費するため、1日150件が安全な上限
- Total Videosに達したら処理完了
