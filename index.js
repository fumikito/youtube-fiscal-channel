#!/usr/bin/env node

import dotenv from 'dotenv';
import { authorize } from './lib/auth.js';
import { createYouTubeClient, getChannelInfo, getUploadedVideos } from './lib/youtube.js';

// 環境変数を読み込み
dotenv.config();

const CHANNEL_ID = process.env.CHANNEL_ID;
const SOURCE_PLAYLIST_ID = process.env.SOURCE_PLAYLIST_ID;

/**
 * 使い方を表示
 */
function showUsage() {
  console.log(`
使い方:
  node index.js auth              - OAuth認証を実行してトークンを保存
  node index.js test              - API疎通確認（チャンネル情報を表示）
  node index.js backfill          - 全動画を年度別に振り分け（未実装）
  node index.js backfill --dry-run - ドライラン実行（未実装）
  node index.js sync <件数>        - 直近N件を同期（未実装）
  `);
}

/**
 * 認証コマンド
 */
async function authCommand() {
  console.log('[AUTH] OAuth認証を開始します...\n');

  try {
    await authorize(true); // 強制的に新規認証
    console.log('\n[SUCCESS] 認証が完了しました!');
    console.log('[INFO] token.json が作成されました。以降はこのトークンが使用されます。');
  } catch (error) {
    console.error('\n[ERROR] 認証に失敗しました:', error.message);
    process.exit(1);
  }
}

/**
 * テストコマンド（疎通確認）
 */
async function testCommand() {
  console.log('[TEST] API疎通確認を開始します...\n');

  if (!CHANNEL_ID) {
    console.error('[ERROR] CHANNEL_ID が .env に設定されていません');
    console.log('[INFO] .env.example を参考に .env ファイルを作成してください');
    process.exit(1);
  }

  try {
    // 認証
    const auth = await authorize();
    const youtube = createYouTubeClient(auth);

    // チャンネル情報を取得
    console.log(`[INFO] チャンネル情報を取得中... (ID: ${CHANNEL_ID})\n`);
    const channelInfo = await getChannelInfo(youtube, CHANNEL_ID);

    console.log('='.repeat(60));
    console.log('チャンネル情報:');
    console.log('='.repeat(60));
    console.log(`タイトル: ${channelInfo.snippet.title}`);
    console.log(`説明: ${channelInfo.snippet.description.slice(0, 100)}...`);
    console.log(`公開日: ${channelInfo.snippet.publishedAt}`);
    console.log(`動画数: ${channelInfo.statistics.videoCount}`);
    console.log(`視聴回数: ${channelInfo.statistics.viewCount}`);
    console.log(`登録者数: ${channelInfo.statistics.subscriberCount}`);
    console.log('='.repeat(60));

    // SOURCE_PLAYLIST_IDが設定されているか確認
    if (!SOURCE_PLAYLIST_ID) {
      console.error('\n[ERROR] SOURCE_PLAYLIST_ID が .env に設定されていません');
      console.log('[INFO] .env に SOURCE_PLAYLIST_ID=PLxxxxxxxxx を追加してください');
      console.log('[INFO] 動画が含まれている再生リストのIDを設定してください');
      process.exit(1);
    }

    // 再生リストから動画を取得（限定公開・非公開含む）
    console.log(`\n[INFO] 再生リスト（ID: ${SOURCE_PLAYLIST_ID}）から直近20件の動画を取得中...\n`);
    const videos = await getUploadedVideos(youtube, SOURCE_PLAYLIST_ID, 20);

    console.log('='.repeat(60));
    console.log('直近の動画:');
    console.log('='.repeat(60));
    videos.forEach((video, index) => {
      const { title, publishedAt } = video.snippet;
      const videoId = video.contentDetails.videoId;
      console.log(`${index + 1}. ${title}`);
      console.log(`   公開日: ${publishedAt}`);
      console.log(`   URL: https://www.youtube.com/watch?v=${videoId}`);
      console.log('');
    });
    console.log('='.repeat(60));

    console.log('\n[SUCCESS] 疎通確認が完了しました!');
  } catch (error) {
    console.error('\n[ERROR] テスト実行中にエラーが発生しました:', error.message);
    if (error.code === 'ENOENT' && error.path?.includes('token.json')) {
      console.log('\n[HINT] まず "node index.js auth" で認証を行ってください');
    }
    process.exit(1);
  }
}

/**
 * メイン処理
 */
async function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  switch (command) {
    case 'auth':
      await authCommand();
      break;

    case 'test':
      await testCommand();
      break;

    case 'backfill':
      console.log('[ERROR] backfill コマンドは未実装です');
      break;

    case 'sync':
      console.log('[ERROR] sync コマンドは未実装です');
      break;

    default:
      showUsage();
      break;
  }
}

main().catch((error) => {
  console.error('[FATAL]', error);
  process.exit(1);
});
