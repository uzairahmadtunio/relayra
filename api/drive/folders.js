import { driveList, getGoogleAuth, notConnected, sendJson } from '../_google.js';

export default async function handler(req, res) {
  const auth = await getGoogleAuth(req, res);
  if (!auth) return notConnected(res);
  try {
    const folders = await driveList(
      auth.accessToken,
      "mimeType = 'application/vnd.google-apps.folder' and trashed = false",
      'files(id,name,modifiedTime)'
    );
    sendJson(res, 200, {
      folders: folders.map((f) => ({ id: f.id, name: f.name })),
    });
  } catch (e) {
    sendJson(res, e.status || 502, {
      error: 'drive_error',
      message: e.message || 'Drive folders nahi mile.',
    });
  }
}
