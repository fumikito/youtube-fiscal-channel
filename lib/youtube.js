import { google } from 'googleapis';

/**
 * YouTube API クライアントを作成
 * @param {OAuth2Client} auth
 * @returns {youtube_v3.Youtube}
 */
export function createYouTubeClient(auth) {
  return google.youtube({ version: 'v3', auth });
}

/**
 * チャンネル情報を取得（疎通確認用）
 * @param {youtube_v3.Youtube} youtube
 * @param {string} channelId
 * @returns {Promise<Object>}
 */
export async function getChannelInfo(youtube, channelId) {
  try {
    const response = await youtube.channels.list({
      part: ['snippet', 'contentDetails', 'statistics'],
      id: [channelId],
    });

    if (!response.data.items || response.data.items.length === 0) {
      throw new Error(`チャンネルが見つかりません: ${channelId}`);
    }

    return response.data.items[0];
  } catch (error) {
    console.error('[ERROR] チャンネル情報取得エラー:', error.message);
    throw error;
  }
}

/**
 * 認証済みユーザーのチャンネル情報を取得
 * @param {youtube_v3.Youtube} youtube
 * @returns {Promise<Object>}
 */
export async function getMyChannelInfo(youtube) {
  try {
    const response = await youtube.channels.list({
      part: ['snippet', 'contentDetails', 'statistics'],
      mine: true,
    });

    if (!response.data.items || response.data.items.length === 0) {
      throw new Error('認証済みユーザーのチャンネルが見つかりません');
    }

    return response.data.items[0];
  } catch (error) {
    console.error('[ERROR] チャンネル情報取得エラー:', error.message);
    throw error;
  }
}

/**
 * チャンネルのアップロード動画一覧を取得
 * @param {youtube_v3.Youtube} youtube
 * @param {string} uploadsPlaylistId
 * @param {number} maxResults - 取得する最大件数
 * @param {number} offset - スキップする件数（デフォルト0）
 * @returns {Promise<Array>}
 */
export async function getUploadedVideos(youtube, uploadsPlaylistId, maxResults = 50, offset = 0) {
  const videos = [];
  let pageToken = null;
  let skipped = 0;

  try {
    do {
      const response = await youtube.playlistItems.list({
        part: ['snippet', 'contentDetails'],
        playlistId: uploadsPlaylistId,
        maxResults: 50,
        pageToken: pageToken || undefined,
      });

      if (response.data.items) {
        for (const item of response.data.items) {
          // オフセット分をスキップ
          if (skipped < offset) {
            skipped++;
            continue;
          }
          videos.push(item);
          // 指定件数に達したら終了
          if (videos.length >= maxResults) {
            break;
          }
        }
      }

      // 指定件数に達したら終了
      if (videos.length >= maxResults) {
        break;
      }

      pageToken = response.data.nextPageToken;
    } while (pageToken);

    console.log(`[INFO] 取得した動画数: ${videos.length}` + (offset > 0 ? ` (オフセット: ${offset})` : ''));
    return videos;
  } catch (error) {
    console.error('[ERROR] 動画一覧取得エラー:', error.message);
    throw error;
  }
}

/**
 * 指定チャンネルの全アップロード動画を取得
 * @param {youtube_v3.Youtube} youtube
 * @param {string} channelId
 * @param {number} maxResults
 * @returns {Promise<Array>}
 */
export async function getAllChannelVideos(youtube, channelId, maxResults = 50) {
  // チャンネル情報からアップロードプレイリストIDを取得
  const channelInfo = await getChannelInfo(youtube, channelId);
  const uploadsPlaylistId = channelInfo.contentDetails.relatedPlaylists.uploads;

  console.log(`[INFO] アップロードプレイリストID: ${uploadsPlaylistId}`);

  return getUploadedVideos(youtube, uploadsPlaylistId, maxResults);
}

/**
 * 認証済みユーザーのチャンネルの全アップロード動画を取得（限定公開・非公開含む）
 * @param {youtube_v3.Youtube} youtube
 * @param {number} maxResults
 * @returns {Promise<Array>}
 */
export async function getMyChannelVideos(youtube, maxResults = 50) {
  // 認証済みユーザーのチャンネル情報を取得
  const channelInfo = await getMyChannelInfo(youtube);
  const uploadsPlaylistId = channelInfo.contentDetails.relatedPlaylists.uploads;

  console.log(`[INFO] アップロードプレイリストID: ${uploadsPlaylistId}`);
  console.log(`[INFO] チャンネル名: ${channelInfo.snippet.title}`);

  return getUploadedVideos(youtube, uploadsPlaylistId, maxResults);
}

/**
 * チャンネルの再生リスト一覧を取得
 * @param {youtube_v3.Youtube} youtube
 * @param {string} channelId
 * @returns {Promise<Array>}
 */
export async function getChannelPlaylists(youtube, channelId) {
  const playlists = [];
  let pageToken = null;

  try {
    do {
      const response = await youtube.playlists.list({
        part: ['snippet', 'contentDetails'],
        channelId: channelId,
        maxResults: 50,
        pageToken: pageToken || undefined,
      });

      if (response.data.items) {
        playlists.push(...response.data.items);
      }

      pageToken = response.data.nextPageToken;
    } while (pageToken);

    console.log(`[INFO] 取得した再生リスト数: ${playlists.length}`);
    return playlists;
  } catch (error) {
    console.error('[ERROR] 再生リスト一覧取得エラー:', error.message);
    throw error;
  }
}

/**
 * 認証済みユーザーの再生リスト一覧を取得
 * @param {youtube_v3.Youtube} youtube
 * @returns {Promise<Array>}
 */
export async function getMyPlaylists(youtube) {
  const playlists = [];
  let pageToken = null;

  try {
    do {
      const response = await youtube.playlists.list({
        part: ['snippet', 'contentDetails', 'status'],
        mine: true,
        maxResults: 50,
        pageToken: pageToken || undefined,
      });

      if (response.data.items) {
        playlists.push(...response.data.items);
      }

      pageToken = response.data.nextPageToken;
    } while (pageToken);

    console.log(`[INFO] 取得した再生リスト数: ${playlists.length}`);
    return playlists;
  } catch (error) {
    console.error('[ERROR] 再生リスト一覧取得エラー:', error.message);
    throw error;
  }
}

/**
 * プレイリスト内の動画ID一覧を取得
 * @param {youtube_v3.Youtube} youtube
 * @param {string} playlistId
 * @returns {Promise<Set<string>>} 動画IDのSet
 */
export async function getPlaylistVideoIds(youtube, playlistId) {
  const videoIds = new Set();
  let pageToken = null;

  try {
    do {
      const response = await youtube.playlistItems.list({
        part: ['contentDetails'],
        playlistId: playlistId,
        maxResults: 50,
        pageToken: pageToken || undefined,
      });

      if (response.data.items) {
        response.data.items.forEach(item => {
          videoIds.add(item.contentDetails.videoId);
        });
      }

      pageToken = response.data.nextPageToken;
    } while (pageToken);

    return videoIds;
  } catch (error) {
    console.error('[ERROR] プレイリスト動画一覧取得エラー:', error.message);
    throw error;
  }
}

/**
 * プレイリストIDを直接指定してプレイリスト情報を取得
 * @param {youtube_v3.Youtube} youtube
 * @param {string[]} playlistIds - プレイリストIDの配列（最大50件）
 * @returns {Promise<Array>}
 */
export async function getPlaylistsById(youtube, playlistIds) {
  try {
    const response = await youtube.playlists.list({
      part: ['snippet', 'contentDetails', 'status'],
      id: playlistIds,
      maxResults: 50,
    });

    return response.data.items || [];
  } catch (error) {
    console.error('[ERROR] プレイリスト取得エラー:', error.message);
    throw error;
  }
}

/**
 * プレイリストに動画を追加
 * @param {youtube_v3.Youtube} youtube
 * @param {string} playlistId - 追加先のプレイリストID
 * @param {string} videoId - 追加する動画のID
 * @returns {Promise<Object>} 追加された playlistItem
 */
export async function addVideoToPlaylist(youtube, playlistId, videoId) {
  try {
    const response = await youtube.playlistItems.insert({
      part: ['snippet'],
      requestBody: {
        snippet: {
          playlistId: playlistId,
          resourceId: {
            kind: 'youtube#video',
            videoId: videoId,
          },
        },
      },
    });

    return response.data;
  } catch (error) {
    console.error('[ERROR] プレイリスト追加エラー:', error.message);
    throw error;
  }
}

/**
 * search.list APIを使って認証済みユーザーの動画を検索
 * @param {youtube_v3.Youtube} youtube
 * @param {number} maxResults - 取得する最大件数
 * @returns {Promise<Array>}
 */
export async function searchMyVideos(youtube, maxResults = 50) {
  const videos = [];
  let pageToken = null;

  try {
    do {
      const response = await youtube.search.list({
        part: ['snippet'],
        forMine: true,
        type: ['video'],
        maxResults: Math.min(maxResults - videos.length, 50),
        pageToken: pageToken || undefined,
        order: 'date', // 新しい順
      });

      if (response.data.items) {
        videos.push(...response.data.items);
      }

      pageToken = response.data.nextPageToken;

      // 指定件数に達したら終了
      if (videos.length >= maxResults) {
        break;
      }
    } while (pageToken);

    console.log(`[INFO] 取得した動画数: ${videos.length}`);
    return videos;
  } catch (error) {
    console.error('[ERROR] 動画検索エラー:', error.message);
    throw error;
  }
}

/**
 * search.list APIを使って特定チャンネルの動画を検索（認証済みでアクセス）
 * @param {youtube_v3.Youtube} youtube
 * @param {string} channelId
 * @param {number} maxResults - 取得する最大件数
 * @returns {Promise<Array>}
 */
export async function searchChannelVideos(youtube, channelId, maxResults = 50) {
  const videos = [];
  let pageToken = null;

  try {
    do {
      const response = await youtube.search.list({
        part: ['snippet'],
        channelId: channelId,
        type: ['video'],
        maxResults: Math.min(maxResults - videos.length, 50),
        pageToken: pageToken || undefined,
        order: 'date', // 新しい順
      });

      if (response.data.items) {
        videos.push(...response.data.items);
      }

      pageToken = response.data.nextPageToken;

      // 指定件数に達したら終了
      if (videos.length >= maxResults) {
        break;
      }
    } while (pageToken);

    console.log(`[INFO] 取得した動画数: ${videos.length}`);
    return videos;
  } catch (error) {
    console.error('[ERROR] 動画検索エラー:', error.message);
    throw error;
  }
}
