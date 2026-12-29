import { driveList, getGoogleAuth, notConnected, safeMessage, sendJson, isDriveId } from './_google.js';
import { validConnectionId } from './_connections.js';

// --- api/drive/folders.js ---
export async function folders(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'method', message: 'Sirf GET.' });
  }
  const url = new URL(req.url, 'https://relayra-kappa.vercel.app');
  const auth = await getGoogleAuth(req, res, validConnectionId(url.searchParams.get('connectionId') || '') || undefined);
  if (!auth) return notConnected(res);
  try {
    const folders = await driveList(
      auth.accessToken,
      "mimeType = 'application/vnd.google-apps.folder' and trashed = false",
      'files(id,name,modifiedTime)'
    );
    sendJson(res, 200, {
      connectionId: auth.data.connectionId || null,
      accountLabel: auth.data.accountLabel || auth.data.email || null,
      folders: folders.map((f) => ({ id: f.id, name: f.name })),
    });
  } catch (e) {
    sendJson(res, e.status || 502, {
      error: 'drive_error',
      message: safeMessage(e.message, 'Drive folders nahi mile.'),
    });
  }
}

// --- api/drive/scan.js ---
const FOLDER_MIME = 'application/vnd.google-apps.folder';

function classify(file) {
  const name = (file.name || '').toLowerCase();
  if ((file.mimeType || '').startsWith('video/')) return 'video';
  if ((file.mimeType || '').startsWith('image/')) return 'cover';
  if (file.mimeType === 'text/plain' || name.endsWith('.txt')) return 'caption';
  return null;
}

function leadingNumber(name) {
  const m = /^\s*0*(\d+)/.exec(name || '');
  return m ? parseInt(m[1], 10) : null;
}

export async function scan(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'method', message: 'Sirf GET.' });
  }
  const url = new URL(req.url, 'https://relayra-kappa.vercel.app');
  const auth = await getGoogleAuth(req, res, validConnectionId(url.searchParams.get('connectionId') || '') || undefined);
  if (!auth) return notConnected(res);
  const folderId = url.searchParams.get('folderId');
  if (!isDriveId(folderId)) {
    return sendJson(res, 400, { error: 'invalid_folder', message: 'folderId sahi nahi hai.' });
  }
  try {
    const children = await driveList(
      auth.accessToken,
      `'${folderId.replace(/'/g, "\\'")}' in parents and trashed = false`
    );
    // One level deep: files inside subfolders (Videos/ Covers/ Captions/) count too.
    let files = children.filter((f) => f.mimeType !== FOLDER_MIME);
    const subfolders = children.filter((f) => f.mimeType === FOLDER_MIME);
    for (const sub of subfolders) {
      const inner = await driveList(
        auth.accessToken,
        `'${sub.id.replace(/'/g, "\\'")}' in parents and trashed = false`
      );
      files.push(
        ...inner
          .filter((f) => f.mimeType !== FOLDER_MIME)
          .map((f) => ({ ...f, sourceFolder: sub.name }))
      );
    }

    const byNumber = new Map();
    const unnumbered = [];
    for (const file of files) {
      const kind = classify(file);
      if (!kind) continue;
      const number = leadingNumber(file.name);
      if (number === null) {
        unnumbered.push({ id: file.id, name: file.name, kind });
        continue;
      }
      if (!byNumber.has(number)) {
        byNumber.set(number, { number, video: [], cover: [], caption: [] });
      }
      byNumber.get(number)[kind].push(file);
    }

    const sets = [];
    for (const group of [...byNumber.values()].sort((a, b) => a.number - b.number)) {
      // Never guess: if a slot has 2+ candidates it stays empty + ambiguous list.
      const pick = (arr) =>
        arr.length === 1
          ? { id: arr[0].id, name: arr[0].name, size: Number(arr[0].size || 0) }
          : null;
      const ambiguous = {};
      for (const kind of ['video', 'cover', 'caption']) {
        if (group[kind].length > 1) {
          ambiguous[kind] = group[kind].map((f) => ({ id: f.id, name: f.name }));
        }
      }
      const caption = pick(group.caption);
      let captionText = null;
      if (caption && caption.size > 0 && caption.size <= 20000) {
        const r = await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(caption.id)}?alt=media`,
          { headers: { Authorization: `Bearer ${auth.accessToken}` } }
        );
        if (r.ok) captionText = (await r.text()).slice(0, 5000);
      }
      const video = pick(group.video);
      const cover = pick(group.cover);
      sets.push({
        number: group.number,
        video,
        cover,
        caption,
        captionText,
        ambiguous: Object.keys(ambiguous).length ? ambiguous : undefined,
        complete: Boolean(video && cover && caption),
      });
    }

    sendJson(res, 200, {
      connectionId: auth.data.connectionId || null,
      folderId,
      sets,
      unnumbered,
      counts: {
        totalFiles: files.length,
        sets: sets.length,
        complete: sets.filter((s) => s.complete).length,
        incomplete: sets.filter((s) => !s.complete).length,
        ambiguous: sets.filter((s) => s.ambiguous).length,
        unnumbered: unnumbered.length,
      },
    });
  } catch (e) {
    sendJson(res, e.status || 502, {
      error: 'drive_error',
      message: safeMessage(e.message, 'Drive scan fail ho gaya.'),
    });
  }
}
