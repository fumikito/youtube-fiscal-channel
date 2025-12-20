import { google } from 'googleapis';
import fs from 'fs/promises';
import path from 'path';
import http from 'http';
import { URL } from 'url';
import open from 'open';

const SCOPES = ['https://www.googleapis.com/auth/youtube'];
const TOKEN_PATH = path.join(process.cwd(), 'token.json');
const CREDENTIALS_PATH = path.join(process.cwd(), 'credentials.json');

/**
 * credentials.jsonからOAuth2クライアントを作成
 * @returns {Promise<OAuth2Client>}
 */
export async function createOAuth2Client() {
  const credentialsContent = await fs.readFile(CREDENTIALS_PATH, 'utf-8');
  const credentials = JSON.parse(credentialsContent);

  const { client_id, client_secret, redirect_uris } = credentials.installed;

  const oauth2Client = new google.auth.OAuth2(
    client_id,
    client_secret,
    redirect_uris[0]
  );

  return oauth2Client;
}

/**
 * 保存済みのトークンを読み込む
 * @returns {Promise<Object|null>}
 */
async function loadToken() {
  try {
    const tokenContent = await fs.readFile(TOKEN_PATH, 'utf-8');
    return JSON.parse(tokenContent);
  } catch (error) {
    return null;
  }
}

/**
 * トークンをファイルに保存
 * @param {Object} token
 */
async function saveToken(token) {
  await fs.writeFile(TOKEN_PATH, JSON.stringify(token, null, 2));
  console.log('[INFO] トークンを token.json に保存しました');
}

/**
 * 新規認証フローを実行してトークンを取得
 * @param {OAuth2Client} oauth2Client
 * @returns {Promise<Object>}
 */
async function getNewToken(oauth2Client) {
  return new Promise((resolve, reject) => {
    // ローカルサーバーを起動してコールバックを受け取る
    const server = http.createServer(async (req, res) => {
      try {
        const url = new URL(req.url, 'http://localhost:3000');

        if (url.pathname === '/oauth2callback') {
          const code = url.searchParams.get('code');

          if (!code) {
            res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<h1>エラー: 認証コードが取得できませんでした</h1>');
            server.close();
            reject(new Error('認証コードが取得できませんでした'));
            return;
          }

          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h1>✅ 認証成功!</h1><p>このウィンドウを閉じてターミナルに戻ってください。</p>');

          server.close();

          // 認証コードをトークンに交換
          const { tokens } = await oauth2Client.getToken(code);
          resolve(tokens);
        }
      } catch (error) {
        reject(error);
      }
    });

    server.listen(3000, () => {
      const authUrl = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: SCOPES,
        redirect_uri: 'http://localhost:3000/oauth2callback',
      });

      console.log('[INFO] ブラウザで認証を行ってください...');
      console.log('[INFO] URL:', authUrl);

      // ブラウザを自動で開く
      open(authUrl).catch(() => {
        console.log('[WARN] ブラウザを自動で開けませんでした。上記URLを手動でブラウザで開いてください。');
      });
    });
  });
}

/**
 * 認証済みのOAuth2クライアントを取得
 * @param {boolean} forceNew - 既存トークンを無視して新規認証を行うか
 * @returns {Promise<OAuth2Client>}
 */
export async function authorize(forceNew = false) {
  const oauth2Client = await createOAuth2Client();

  if (!forceNew) {
    const token = await loadToken();
    if (token) {
      oauth2Client.setCredentials(token);
      console.log('[INFO] 保存済みトークンを使用します');
      return oauth2Client;
    }
  }

  console.log('[INFO] 新規認証を開始します...');
  const token = await getNewToken(oauth2Client);
  await saveToken(token);
  oauth2Client.setCredentials(token);

  return oauth2Client;
}
