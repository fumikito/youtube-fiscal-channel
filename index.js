#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { authorize } from './lib/auth.js';
import { createYouTubeClient, getChannelInfo, getUploadedVideos, getMyPlaylists, getPlaylistsById, getPlaylistVideoIds, addVideoToPlaylist } from './lib/youtube.js';
import { getVideoFiscalYear } from './lib/utils.js';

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
  node index.js auth                    - OAuth認証を実行してトークンを保存
  node index.js test                    - API疎通確認（チャンネル情報を表示）
  node index.js verify-playlists        - playlist.jsonのプレイリストが存在するか確認
  node index.js check [件数] [オフセット] - 動画の年度判定とプレイリスト所属状況を確認
  node index.js backfill [件数] [オフセット]          - 動画を年度別プレイリストに追加
  node index.js backfill [件数] [オフセット] --dry-run - ドライラン（実際には追加しない）
  node index.js sync <件数>                           - 直近N件を同期（未実装）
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

    // 認証済みユーザーの再生リスト一覧を取得（mine=true）
    console.log('\n[INFO] 認証済みユーザーの再生リスト一覧を取得中（mine=true）...\n');
    const playlists = await getMyPlaylists(youtube);

    console.log('='.repeat(60));
    console.log('再生リスト一覧:');
    console.log('='.repeat(60));
    if (playlists.length > 0) {
      playlists.forEach((playlist, index) => {
        const { title } = playlist.snippet;
        const playlistId = playlist.id;
        const itemCount = playlist.contentDetails.itemCount;
        const privacyStatus = playlist.status?.privacyStatus || 'unknown';
        console.log(`${index + 1}. ${title}`);
        console.log(`   ID: ${playlistId}`);
        console.log(`   動画数: ${itemCount}`);
        console.log(`   公開状態: ${privacyStatus}`);
        console.log('');
      });
    } else {
      console.log('再生リストが見つかりませんでした。');
      console.log('※ mine=true は所有者のチャンネルのみ対応している可能性があります。');
    }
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
 * プレイリスト検証コマンド
 * playlist.json に記載されたプレイリストIDがYouTubeに存在するか確認
 */
async function verifyPlaylistsCommand() {
  console.log('[VERIFY] playlist.json のプレイリストを検証します...\n');

  // playlist.json を読み込む
  const playlistJsonPath = path.join(process.cwd(), 'playlist.json');
  if (!fs.existsSync(playlistJsonPath)) {
    console.error('[ERROR] playlist.json が見つかりません');
    console.log('[INFO] playlist.sample.json を参考に playlist.json を作成してください');
    process.exit(1);
  }

  let playlistMapping;
  try {
    const jsonContent = fs.readFileSync(playlistJsonPath, 'utf-8');
    playlistMapping = JSON.parse(jsonContent);
  } catch (error) {
    console.error('[ERROR] playlist.json の読み込みに失敗しました:', error.message);
    process.exit(1);
  }

  const fiscalYears = Object.keys(playlistMapping);
  console.log(`[INFO] 検証対象の年度: ${fiscalYears.join(', ')}\n`);

  try {
    // 認証
    const auth = await authorize();
    const youtube = createYouTubeClient(auth);

    // プレイリストIDを直接指定して取得
    const playlistIds = Object.values(playlistMapping);
    console.log(`[INFO] ${playlistIds.length}件のプレイリストを直接取得中...\n`);
    const playlists = await getPlaylistsById(youtube, playlistIds);

    // プレイリストIDをキーとしたマップを作成
    const playlistMap = new Map();
    playlists.forEach(pl => {
      playlistMap.set(pl.id, pl);
    });

    console.log('='.repeat(60));
    console.log('検証結果:');
    console.log('='.repeat(60));

    let allValid = true;
    for (const [year, playlistId] of Object.entries(playlistMapping)) {
      const playlist = playlistMap.get(playlistId);

      if (playlist) {
        const title = playlist.snippet.title;
        const itemCount = playlist.contentDetails.itemCount;
        const privacyStatus = playlist.status?.privacyStatus || 'unknown';
        console.log(`[OK] ${year}年度: ${title}`);
        console.log(`     ID: ${playlistId}`);
        console.log(`     動画数: ${itemCount}`);
        console.log(`     公開状態: ${privacyStatus}`);
      } else {
        console.log(`[NG] ${year}年度: プレイリストが見つかりません`);
        console.log(`     ID: ${playlistId}`);
        allValid = false;
      }
      console.log('');
    }

    console.log('='.repeat(60));

    if (allValid) {
      console.log('\n[SUCCESS] すべてのプレイリストが確認できました!');
    } else {
      console.log('\n[WARNING] 一部のプレイリストが見つかりませんでした');
      console.log('[INFO] プレイリストIDが正しいか、またはアクセス権限があるか確認してください');
    }
  } catch (error) {
    console.error('\n[ERROR] 検証中にエラーが発生しました:', error.message);
    if (error.code === 'ENOENT' && error.path?.includes('token.json')) {
      console.log('\n[HINT] まず "node index.js auth" で認証を行ってください');
    }
    process.exit(1);
  }
}

/**
 * 動画チェックコマンド
 * 動画の年度判定とプレイリスト所属状況を確認
 */
async function checkCommand(limit = 10, offset = 0) {
  console.log(`[CHECK] 動画の年度判定とプレイリスト所属状況を確認します...\n`);
  console.log(`[INFO] 取得件数: ${limit}, オフセット: ${offset}\n`);

  // 必要な設定を確認
  if (!SOURCE_PLAYLIST_ID) {
    console.error('[ERROR] SOURCE_PLAYLIST_ID が .env に設定されていません');
    process.exit(1);
  }

  const fiscalStartMonth = parseInt(process.env.FISCAL_START_MONTH || '4', 10);
  console.log(`[INFO] 年度開始月: ${fiscalStartMonth}月\n`);

  // playlist.json を読み込む
  const playlistJsonPath = path.join(process.cwd(), 'playlist.json');
  if (!fs.existsSync(playlistJsonPath)) {
    console.error('[ERROR] playlist.json が見つかりません');
    process.exit(1);
  }

  let playlistMapping;
  try {
    const jsonContent = fs.readFileSync(playlistJsonPath, 'utf-8');
    playlistMapping = JSON.parse(jsonContent);
  } catch (error) {
    console.error('[ERROR] playlist.json の読み込みに失敗しました:', error.message);
    process.exit(1);
  }

  try {
    // 認証
    const auth = await authorize();
    const youtube = createYouTubeClient(auth);

    // ソースプレイリストから動画を取得
    console.log(`[INFO] ソースプレイリストから動画を取得中...\n`);
    const videos = await getUploadedVideos(youtube, SOURCE_PLAYLIST_ID, limit, offset);

    if (videos.length === 0) {
      console.log('[INFO] 動画が見つかりませんでした');
      return;
    }

    // 各年度のプレイリストに含まれる動画IDを取得
    console.log('[INFO] 年度別プレイリストの動画一覧を取得中...\n');
    const playlistVideoSets = new Map();
    for (const [year, playlistId] of Object.entries(playlistMapping)) {
      const videoIds = await getPlaylistVideoIds(youtube, playlistId);
      playlistVideoSets.set(year, videoIds);
      console.log(`[INFO] ${year}年度: ${videoIds.size}件の動画`);
    }

    console.log('\n' + '='.repeat(70));
    console.log('チェック結果:');
    console.log('='.repeat(70));

    let needsAction = 0;
    let alreadyDone = 0;
    let noPlaylist = 0;

    for (const video of videos) {
      const videoId = video.contentDetails.videoId;
      const title = video.snippet.title;
      const publishedAt = video.snippet.publishedAt;

      // 年度を判定
      const fiscalYear = getVideoFiscalYear(video, fiscalStartMonth);
      const targetPlaylistId = playlistMapping[fiscalYear.toString()];

      // 対象プレイリストの有無をチェック
      if (!targetPlaylistId) {
        console.log(`[SKIP] ${title}`);
        console.log(`       公開日: ${publishedAt} → ${fiscalYear}年度`);
        console.log(`       対象プレイリストなし`);
        console.log('');
        noPlaylist++;
        continue;
      }

      // 既にプレイリストに含まれているかチェック
      const targetVideoIds = playlistVideoSets.get(fiscalYear.toString());
      const isAlreadyInPlaylist = targetVideoIds?.has(videoId) || false;

      if (isAlreadyInPlaylist) {
        console.log(`[DONE] ${title}`);
        console.log(`       公開日: ${publishedAt} → ${fiscalYear}年度`);
        console.log(`       既に所属済み`);
        alreadyDone++;
      } else {
        console.log(`[TODO] ${title}`);
        console.log(`       公開日: ${publishedAt} → ${fiscalYear}年度`);
        console.log(`       追加が必要: ${playlistMapping[fiscalYear.toString()]}`);
        needsAction++;
      }
      console.log('');
    }

    console.log('='.repeat(70));
    console.log('\nサマリー:');
    console.log(`  チェック件数: ${videos.length}`);
    console.log(`  追加が必要:   ${needsAction}`);
    console.log(`  適用済み:     ${alreadyDone}`);
    console.log(`  対象外:       ${noPlaylist}`);

    if (needsAction > 0) {
      console.log('\n[INFO] 追加が必要な動画があります。backfill コマンドで適用できます。');
    } else if (alreadyDone === videos.length - noPlaylist) {
      console.log('\n[SUCCESS] すべての動画が正しいプレイリストに所属しています!');
    }
  } catch (error) {
    console.error('\n[ERROR] チェック中にエラーが発生しました:', error.message);
    if (error.code === 'ENOENT' && error.path?.includes('token.json')) {
      console.log('\n[HINT] まず "node index.js auth" で認証を行ってください');
    }
    process.exit(1);
  }
}

/**
 * バックフィルコマンド
 * 動画を年度別プレイリストに追加
 */
async function backfillCommand(limit = 50, offset = 0, dryRun = false) {
  const modeLabel = dryRun ? '[DRY-RUN]' : '[BACKFILL]';
  console.log(`${modeLabel} 動画を年度別プレイリストに追加します...\n`);
  console.log(`[INFO] 取得件数: ${limit}, オフセット: ${offset}\n`);

  if (dryRun) {
    console.log('[INFO] ドライランモード: 実際の追加は行いません\n');
  }

  // 必要な設定を確認
  if (!SOURCE_PLAYLIST_ID) {
    console.error('[ERROR] SOURCE_PLAYLIST_ID が .env に設定されていません');
    process.exit(1);
  }

  const fiscalStartMonth = parseInt(process.env.FISCAL_START_MONTH || '4', 10);
  console.log(`[INFO] 年度開始月: ${fiscalStartMonth}月\n`);

  // playlist.json を読み込む
  const playlistJsonPath = path.join(process.cwd(), 'playlist.json');
  if (!fs.existsSync(playlistJsonPath)) {
    console.error('[ERROR] playlist.json が見つかりません');
    process.exit(1);
  }

  let playlistMapping;
  try {
    const jsonContent = fs.readFileSync(playlistJsonPath, 'utf-8');
    playlistMapping = JSON.parse(jsonContent);
  } catch (error) {
    console.error('[ERROR] playlist.json の読み込みに失敗しました:', error.message);
    process.exit(1);
  }

  try {
    // 認証
    const auth = await authorize();
    const youtube = createYouTubeClient(auth);

    // ソースプレイリストから動画を取得
    console.log(`[INFO] ソースプレイリストから動画を取得中...\n`);
    const videos = await getUploadedVideos(youtube, SOURCE_PLAYLIST_ID, limit, offset);

    if (videos.length === 0) {
      console.log('[INFO] 動画が見つかりませんでした');
      return;
    }

    // 各年度のプレイリストに含まれる動画IDを取得
    console.log('[INFO] 年度別プレイリストの動画一覧を取得中...\n');
    const playlistVideoSets = new Map();
    for (const [year, playlistId] of Object.entries(playlistMapping)) {
      const videoIds = await getPlaylistVideoIds(youtube, playlistId);
      playlistVideoSets.set(year, videoIds);
      console.log(`[INFO] ${year}年度: ${videoIds.size}件の動画`);
    }

    console.log('\n' + '='.repeat(70));
    console.log(`${modeLabel} 処理開始:`);
    console.log('='.repeat(70));

    let inserted = 0;
    let skipped = 0;
    let noPlaylist = 0;
    let errors = 0;

    for (const video of videos) {
      const videoId = video.contentDetails.videoId;
      const title = video.snippet.title;
      const publishedAt = video.snippet.publishedAt;

      // 年度を判定
      const fiscalYear = getVideoFiscalYear(video, fiscalStartMonth);
      const targetPlaylistId = playlistMapping[fiscalYear.toString()];

      // 対象プレイリストの有無をチェック
      if (!targetPlaylistId) {
        console.log(`[SKIP] ${title}`);
        console.log(`       ${fiscalYear}年度のプレイリストなし`);
        console.log('');
        noPlaylist++;
        continue;
      }

      // 既にプレイリストに含まれているかチェック
      const targetVideoIds = playlistVideoSets.get(fiscalYear.toString());
      const isAlreadyInPlaylist = targetVideoIds?.has(videoId) || false;

      if (isAlreadyInPlaylist) {
        console.log(`[SKIP] ${title}`);
        console.log(`       既に${fiscalYear}年度プレイリストに所属済み`);
        skipped++;
      } else {
        if (dryRun) {
          console.log(`[WOULD ADD] ${title}`);
          console.log(`            公開日: ${publishedAt} → ${fiscalYear}年度`);
          inserted++;
        } else {
          try {
            await addVideoToPlaylist(youtube, targetPlaylistId, videoId);
            console.log(`[ADD] ${title}`);
            console.log(`      → ${fiscalYear}年度プレイリストに追加`);
            inserted++;
            // ローカルのSetにも追加（重複防止）
            targetVideoIds?.add(videoId);
          } catch (error) {
            console.log(`[ERROR] ${title}`);
            console.log(`        追加失敗: ${error.message}`);
            errors++;
          }
        }
      }
      console.log('');
    }

    console.log('='.repeat(70));
    console.log('\nサマリー:');
    console.log(`  処理件数:   ${videos.length}`);
    console.log(`  追加${dryRun ? '予定' : '済み'}:   ${inserted}`);
    console.log(`  スキップ:   ${skipped}`);
    console.log(`  対象外:     ${noPlaylist}`);
    if (errors > 0) {
      console.log(`  エラー:     ${errors}`);
    }

    if (dryRun && inserted > 0) {
      console.log('\n[INFO] --dry-run を外して実行すると、実際に追加されます');
    } else if (!dryRun && inserted > 0) {
      console.log('\n[SUCCESS] プレイリストへの追加が完了しました!');
    } else if (inserted === 0 && skipped > 0) {
      console.log('\n[SUCCESS] すべての動画が既にプレイリストに所属しています!');
    }
  } catch (error) {
    console.error('\n[ERROR] 処理中にエラーが発生しました:', error.message);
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

    case 'verify-playlists':
      await verifyPlaylistsCommand();
      break;

    case 'check': {
      const limit = parseInt(args[1], 10) || 10;
      const offset = parseInt(args[2], 10) || 0;
      await checkCommand(limit, offset);
      break;
    }

    case 'backfill': {
      // --dry-run フラグの検出
      const dryRun = args.includes('--dry-run');
      // 数値の引数を抽出（--dry-run を除く）
      const numArgs = args.slice(1).filter(arg => !arg.startsWith('--'));
      const limit = parseInt(numArgs[0], 10) || 50;
      const offset = parseInt(numArgs[1], 10) || 0;
      await backfillCommand(limit, offset, dryRun);
      break;
    }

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
