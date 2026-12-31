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
      'files(id,name,modifiedTime,parents)'
    );
    sendJson(res, 200, {
      connectionId: auth.data.connectionId || null,
      accountLabel: auth.data.accountLabel || auth.data.email || null,
      folders: (() => {
        const byId = new Map(folders.map((f) => [f.id, f]));
        const pathOf = (f, seen = new Set()) => {
          if (!f || seen.has(f.id)) return f?.name || '';
          seen.add(f.id);
          const parent = (f.parents || []).map((id) => byId.get(id)).find(Boolean);
          return parent ? `${pathOf(parent, seen)}/${f.name}` : f.name;
        };
        return folders
          .map((f) => ({ id: f.id, name: f.name, parentId: f.parents?.[0] || null, path: pathOf(f) }))
          .sort((a, b) => a.path.localeCompare(b.path));
      })(),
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
  const mime = file.mimeType || '';
  if (mime.startsWith('video/') || /\.(mp4|mov|m4v|webm|mkv|avi)$/.test(name)) return 'video';
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/.test(name)) return 'cover';
  if (mime === 'text/plain' || name.endsWith('.txt')) return 'caption';
  return null;
}

// Accepts 001, Video-43, video_43_final, m001, f001, dm-001,
// cover-001, caption001, thumb_001. A bare date-like name is not a set.
export function extractSetNumber(name) {
  const stem = (name || '').replace(/\.[^.]+$/, '').trim();
  let m = /^(?:[a-z]{1,12}[-_ ]?)?0*(\d{1,6})$/i.exec(stem);
  if (m) return parseInt(m[1], 10);
  m = /^(?:video|vid|clip|reel|short|post|set|cover|caption|thumb(?:nail)?|image|photo|dm|m|f)[-_ ]0*(\d{1,6})(?:[-_ ].*)?$/i.exec(stem);
  if (m) return parseInt(m[1], 10);
  m = /^0*(\d{1,6})[-_ ](?:final|edit|copy|v\d+)$/i.exec(stem);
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
    // Recursive scan (bounded): nested project folders such as
    // Project/2026/Videos, Project/Covers/PNG all count. Visited folder
    // and file ids prevent shortcut/cycle duplicates.
    const files = [];
    const seenFolders = new Set();
    const seenFiles = new Set();
    const queue = [{ id: folderId, path: '', depth: 0 }];
    while (queue.length && seenFolders.size < 500 && files.length < 20000) {
      const current = queue.shift();
      if (seenFolders.has(current.id)) continue;
      seenFolders.add(current.id);
      const children = await driveList(
        auth.accessToken,
        `'${current.id.replace(/'/g, "\\'")}' in parents and trashed = false`
      );
      for (const child of children) {
        if (child.mimeType === FOLDER_MIME) {
          if (current.depth < 8) {
            queue.push({ id: child.id, path: current.path ? `${current.path}/${child.name}` : child.name, depth: current.depth + 1 });
          }
        } else if (!seenFiles.has(child.id)) {
          seenFiles.add(child.id);
          files.push({ ...child, sourceFolder: current.path || undefined, sourcePath: current.path ? `${current.path}/${child.name}` : child.name });
        }
      }
    }

    const byNumber = new Map();
    const unnumbered = [];
    for (const file of files) {
      const kind = classify(file);
      if (!kind) continue;
      const number = extractSetNumber(file.name);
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
          ? { id: arr[0].id, name: arr[0].name, size: Number(arr[0].size || 0), sourcePath: arr[0].sourcePath || arr[0].name }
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
        // Caption .txt is optional: video + cover is a complete set,
        // and a lone video is still publishable (title from filename).
        complete: Boolean(video && cover),
        readyToPublish: Boolean(video),
        captionOptional: true,
        missing: [!video && 'video', !cover && 'cover'].filter(Boolean),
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
