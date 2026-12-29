import { getGoogleAuth, isDriveId, notConnected, requireSameOrigin, safeMessage, sendJson } from '../_google.js';

// POST { driveFileId, title, description?, tags?, privacyStatus?, coverFileId? }
// Streams the Drive file into a YouTube resumable upload in 8MB chunks.
// Note: Vercel function time limits apply; very large files may time out.
export const config = { maxDuration: 300 };

const CHUNK = 8 * 1024 * 1024;

async function driveMeta(accessToken, fileId) {
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!r.ok) {
    const body = await r.json().catch(() => null);
    throw { status: r.status, message: body?.error?.message || 'Drive file nahi mili.' };
  }
  return r.json();
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'method', message: 'Sirf POST.' });
  }
  if (!requireSameOrigin(req, res)) return;
  const auth = await getGoogleAuth(req, res);
  if (!auth) return notConnected(res);
  const { driveFileId, title, description, tags, privacyStatus, coverFileId } =
    req.body || {};
  if (!isDriveId(driveFileId) || (coverFileId && !isDriveId(coverFileId))) {
    return sendJson(res, 400, {
      error: 'invalid_file',
      message: 'driveFileId / coverFileId sahi nahi hai.',
    });
  }
  if (typeof title !== 'string' || !title.trim()) {
    return sendJson(res, 400, {
      error: 'missing_fields',
      message: 'title lazmi hai.',
    });
  }
  if (
    (description !== undefined && typeof description !== 'string') ||
    (tags !== undefined &&
      (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string' || t.length > 100)))
  ) {
    return sendJson(res, 400, {
      error: 'invalid_fields',
      message: 'description / tags ki type sahi nahi hai.',
    });
  }
  const privacy = ['public', 'unlisted', 'private'].includes(privacyStatus)
    ? privacyStatus
    : 'unlisted';

  try {
    const meta = await driveMeta(auth.accessToken, driveFileId);
    const total = Number(meta.size || 0);
    if (!total) {
      return sendJson(res, 400, { error: 'empty_file', message: 'Video file khaali hai.' });
    }
    if (meta.mimeType && !String(meta.mimeType).startsWith('video/')) {
      return sendJson(res, 400, { error: 'not_video', message: 'Drive file video nahi hai.' });
    }
    if (total > 2 * 1024 * 1024 * 1024) {
      return sendJson(res, 413, { error: 'too_large', message: 'Video 2GB se bari hai, RELAYRA se publish nahi hogi.' });
    }

    // 1) Start resumable session
    const init = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          'Content-Type': 'application/json',
          'X-Upload-Content-Length': String(total),
          'X-Upload-Content-Type': meta.mimeType || 'video/*',
        },
        body: JSON.stringify({
          snippet: {
            title: String(title).slice(0, 100),
            description: String(description || '').slice(0, 5000),
            tags: Array.isArray(tags) ? tags.slice(0, 30) : [],
          },
          status: { privacyStatus: privacy, selfDeclaredMadeForKids: false },
        }),
      }
    );
    if (!init.ok) {
      const body = await init.json().catch(() => null);
      return sendJson(res, init.status, {
        error: 'youtube_error',
        message: safeMessage(body?.error?.message, 'YouTube upload start nahi hua.'),
      });
    }
    const sessionUrl = init.headers.get('location');
    if (!sessionUrl) {
      return sendJson(res, 502, { error: 'youtube_error', message: 'Upload session nahi mila.' });
    }

    // 2) Stream Drive -> YouTube in chunks
    const driveRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`,
      { headers: { Authorization: `Bearer ${auth.accessToken}` } }
    );
    if (!driveRes.ok || !driveRes.body) {
      return sendJson(res, 502, { error: 'drive_error', message: 'Drive se video download nahi hui.' });
    }
    const reader = driveRes.body.getReader();
    let buffer = Buffer.alloc(0);
    let offset = 0;
    let videoId = null;

    const putChunk = async (chunk, isFinal) => {
      const end = offset + chunk.length - 1;
      const r = await fetch(sessionUrl, {
        method: 'PUT',
        headers: {
          'Content-Length': String(chunk.length),
          'Content-Range': `bytes ${offset}-${end}/${total}`,
        },
        body: chunk,
      });
      if (r.status === 308) {
        offset = end + 1;
        return;
      }
      if (r.ok) {
        const body = await r.json().catch(() => null);
        videoId = body?.id || null;
        offset = end + 1;
        return;
      }
      const body = await r.json().catch(() => null);
      throw {
        status: r.status,
        message: body?.error?.message || `YouTube upload fail (${r.status}).`,
      };
    };

    for (;;) {
      const { done, value } = await reader.read();
      if (value) buffer = Buffer.concat([buffer, Buffer.from(value)]);
      while (buffer.length >= CHUNK && offset + CHUNK < total) {
        await putChunk(buffer.subarray(0, CHUNK), false);
        buffer = buffer.subarray(CHUNK);
      }
      if (done) break;
    }
    if (buffer.length > 0) await putChunk(buffer, true);
    if (!videoId) {
      return sendJson(res, 502, {
        error: 'youtube_error',
        message: 'Upload khatam hua lekin videoId nahi mila.',
      });
    }

    // 3) Optional thumbnail from cover file (failure does not fail publish)
    let thumbnailSet = false;
    let thumbnailError = null;
    if (coverFileId) {
      try {
        const coverMeta = await driveMeta(auth.accessToken, coverFileId);
        const coverRes = await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(coverFileId)}?alt=media`,
          { headers: { Authorization: `Bearer ${auth.accessToken}` } }
        );
        if (!coverRes.ok) throw new Error('cover download fail');
        if (Number(coverMeta.size || 0) > 10 * 1024 * 1024) throw new Error('Cover 10MB se bara hai.');
        const coverBuf = Buffer.from(await coverRes.arrayBuffer());
        const thumb = await fetch(
          `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${auth.accessToken}`,
              'Content-Type': coverMeta.mimeType || 'image/jpeg',
              'Content-Length': String(coverBuf.length),
            },
            body: coverBuf,
          }
        );
        thumbnailSet = thumb.ok;
        if (!thumb.ok) {
          const body = await thumb.json().catch(() => null);
          thumbnailError = safeMessage(body?.error?.message, `Thumbnail fail (${thumb.status})`);
        }
      } catch (e) {
        thumbnailError = safeMessage(e.message, 'Thumbnail fail ho gaya.');
      }
    }

    sendJson(res, 200, {
      videoId,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      privacyStatus: privacy,
      thumbnailSet,
      thumbnailError,
    });
  } catch (e) {
    sendJson(res, e.status || 502, {
      error: 'publish_error',
      message: safeMessage(e.message, 'Publish fail ho gaya.'),
    });
  }
}
