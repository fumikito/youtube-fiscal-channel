/**
 * ユーティリティ関数
 */

/**
 * 日付から年度を算出
 * @param {string|Date} date - 日付（ISO 8601形式の文字列またはDateオブジェクト）
 * @param {number} fiscalStartMonth - 年度開始月（1-12）。デフォルトは4（4月始まり）
 * @returns {number} 年度（例: 2023）
 */
export function getFiscalYear(date, fiscalStartMonth = 4) {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = d.getMonth() + 1; // 0-indexed to 1-indexed

  // 年度開始月より前なら前年度
  if (month < fiscalStartMonth) {
    return year - 1;
  }
  return year;
}

/**
 * 動画情報から年度を取得
 * @param {Object} video - YouTube API から取得した動画オブジェクト
 * @param {number} fiscalStartMonth - 年度開始月
 * @returns {number} 年度
 */
export function getVideoFiscalYear(video, fiscalStartMonth = 4) {
  // playlistItems.list の場合は snippet.publishedAt
  // videos.list の場合は snippet.publishedAt
  const publishedAt = video.snippet?.publishedAt || video.contentDetails?.videoPublishedAt;

  if (!publishedAt) {
    throw new Error('動画の公開日が取得できません');
  }

  return getFiscalYear(publishedAt, fiscalStartMonth);
}