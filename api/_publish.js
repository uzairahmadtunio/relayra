// Shared publish engine (Phase 10): used by the HTTP publish endpoints
// (cookie auth) and the cron publisher (server-stored tokens).
// Functions throw {status, error?, message, code?} with sanitised messages.
import { GRAPH } from './_meta.js';
import { safeMessage } from './_google.js';

const CHUNK = 8 * 1024 * 1024;
const IG_POLL_INTERVAL_MS = 5_000;
const IG_POLL_MAX_MS = 180_000;

export async function driveMeta(accessToken, fileId) {
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!r.ok) {
    const body = await r.json().catch(() => null);
    throw { status: r.status, message: safeMessage(body?.error?.message, 'Drive file nahi mili.') };
  }
  return r.json();
}

// --- YouTube: Drive stream -> resumable upload -----------------------------
export async function publishYouTube({ accessToken, driveAccessToken, driveFileId, title, description, tags, privacyStatus, coverFileId }) {
  const privacy = ['public', 'unlisted', 'private'].includes(privacyStatus) ? privacyStatus : 'unlisted';
  const driveToken = driveAccessToken || accessToken;
  const meta = await driveMeta(driveToken, driveFileId);
  const total = Number(meta.size || 0);
  if (!total) throw { status: 400, error: 'empty_file', message: 'Video file khaali hai.' };
  if (meta.mimeType && !String(meta.mimeType).startsWith('video/')) {
    throw { status: 400, error: 'not_video', message: 'Drive file video nahi hai.' };
  }
  if (total > 2 * 1024 * 1024 * 1024) {
    throw { status: 413, error: 'too_large', message: 'Video 2GB se bari hai, RELAYRA se publish nahi hogi.' };
  }
  const init = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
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
    throw { status: init.status, error: 'youtube_error', message: safeMessage(body?.error?.message, 'YouTube upload start nahi hua.') };
  }
  const sessionUrl = init.headers.get('location');
  if (!sessionUrl) throw { status: 502, error: 'youtube_error', message: 'Upload session nahi mila.' };

  const driveRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${driveToken}` } }
  );
  if (!driveRes.ok || !driveRes.body) {
    throw { status: 502, error: 'drive_error', message: 'Drive se video download nahi hui.' };
  }
  const reader = driveRes.body.getReader();
  let buffer = Buffer.alloc(0);
  let offset = 0;
  let videoId = null;
  const putChunk = async (chunk) => {
    const end = offset + chunk.length - 1;
    const r = await fetch(sessionUrl, {
      method: 'PUT',
      headers: { 'Content-Length': String(chunk.length), 'Content-Range': `bytes ${offset}-${end}/${total}` },
      body: chunk,
    });
    if (r.status === 308) { offset = end + 1; return; }
    if (r.ok) {
      const body = await r.json().catch(() => null);
      videoId = body?.id || null;
      offset = end + 1;
      return;
    }
    const body = await r.json().catch(() => null);
    throw { status: r.status, message: safeMessage(body?.error?.message, `YouTube upload fail (${r.status}).`) };
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (value) buffer = Buffer.concat([buffer, Buffer.from(value)]);
    while (buffer.length >= CHUNK && offset + CHUNK < total) {
      await putChunk(buffer.subarray(0, CHUNK));
      buffer = buffer.subarray(CHUNK);
    }
    if (done) break;
  }
  if (buffer.length > 0) await putChunk(buffer);
  if (!videoId) throw { status: 502, error: 'youtube_error', message: 'Upload khatam hua lekin videoId nahi mila.' };

  let thumbnailSet = false;
  let thumbnailError = null;
  if (coverFileId) {
    try {
      const coverMeta = await driveMeta(driveToken, coverFileId);
      if (Number(coverMeta.size || 0) > 10 * 1024 * 1024) throw new Error('Cover 10MB se bara hai.');
      const coverRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(coverFileId)}?alt=media`,
        { headers: { Authorization: `Bearer ${driveToken}` } }
      );
      if (!coverRes.ok) throw new Error('cover download fail');
      const coverBuf = Buffer.from(await coverRes.arrayBuffer());
      const thumb = await fetch(
        `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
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
  return { videoId, url: `https://www.youtube.com/watch?v=${videoId}`, privacyStatus: privacy, thumbnailSet, thumbnailError };
}

// --- Meta Graph helpers ------------------------------------------------------
function graphError(body, status, fallback) {
  return {
    status: status >= 400 && status < 600 ? status : 502,
    message: safeMessage(body?.error?.message, fallback),
    code: typeof body?.error?.code === 'number' ? body.error.code : undefined,
  };
}
export async function graphPost(path, token, fields) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined && v !== null && v !== '') body.set(k, String(v));
  }
  body.set('access_token', token);
  const r = await fetch(`${GRAPH}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const json = await r.json().catch(() => null);
  if (!r.ok || json?.error) throw graphError(json, r.status, `Meta request fail (${r.status}).`);
  return json;
}
export async function graphGet(path, token) {
  const r = await fetch(`${GRAPH}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const json = await r.json().catch(() => null);
  if (!r.ok || json?.error) throw graphError(json, r.status, `Meta request fail (${r.status}).`);
  return json;
}

// --- Facebook ----------------------------------------------------------------
// page: {id, accessToken}; source: videoUrl OR driveFileId+googleAccessToken
export async function publishFacebook({ page, videoUrl, driveFileId, googleAccessToken, caption, title }) {
  let videoId;
  if (videoUrl) {
    const json = await graphPost(`/${page.id}/videos`, page.accessToken, {
      file_url: videoUrl, description: caption, title,
    });
    videoId = json.id;
  } else {
    if (!googleAccessToken) {
      throw {
        status: 401, error: 'google_not_connected',
        message: 'Drive se video bhejne ke liye Google account bhi connect hona chahiye, ya public videoUrl dein.',
      };
    }
    const meta = await driveMeta(googleAccessToken, driveFileId);
    const total = Number(meta.size || 0);
    if (!total) throw { status: 400, error: 'empty_file', message: 'Video file khaali hai.' };
    const start = await graphPost(`/${page.id}/videos`, page.accessToken, {
      upload_phase: 'start', file_size: total,
    });
    const sessionId = start.upload_session_id;
    videoId = start.video_id;
    if (!sessionId || !videoId) throw { status: 502, message: 'Facebook upload session nahi mila.' };
    let startOffset = Number(start.start_offset || 0);
    let endOffset = Number(start.end_offset || 0);
    const driveRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`,
      { headers: { Authorization: `Bearer ${googleAccessToken}` } }
    );
    if (!driveRes.ok || !driveRes.body) throw { status: 502, message: 'Drive se video download nahi hui.' };
    const reader = driveRes.body.getReader();
    let buffer = Buffer.alloc(0);
    let bufferedFrom = 0;
    let streamDone = false;
    const fillUntil = async (needEnd) => {
      while (!streamDone && bufferedFrom + buffer.length < needEnd) {
        const { done, value } = await reader.read();
        if (value) buffer = Buffer.concat([buffer, Buffer.from(value)]);
        if (done) streamDone = true;
      }
    };
    while (startOffset < total) {
      if (endOffset <= startOffset) endOffset = Math.min(total, startOffset + 4 * 1024 * 1024);
      await fillUntil(endOffset);
      const sliceStart = startOffset - bufferedFrom;
      const chunk = buffer.subarray(sliceStart, sliceStart + (endOffset - startOffset));
      if (chunk.length === 0) throw { status: 502, message: 'Drive stream waqt se pehle khatam ho gayi.' };
      const form = new FormData();
      form.set('upload_phase', 'transfer');
      form.set('upload_session_id', sessionId);
      form.set('start_offset', String(startOffset));
      form.set('video_file_chunk', new Blob([chunk], { type: meta.mimeType || 'video/mp4' }), meta.name || 'video.mp4');
      form.set('access_token', page.accessToken);
      const r = await fetch(`${GRAPH}/${page.id}/videos`, { method: 'POST', body: form });
      const json = await r.json().catch(() => null);
      if (!r.ok || json?.error) throw graphError(json, r.status, `Facebook chunk upload fail (${r.status}).`);
      const nextStart = Number(json.start_offset);
      const nextEnd = Number(json.end_offset);
      if (!Number.isFinite(nextStart) || nextStart <= startOffset) {
        throw { status: 502, message: 'Facebook upload offset aage nahi barha.' };
      }
      buffer = buffer.subarray(nextStart - bufferedFrom);
      bufferedFrom = nextStart;
      startOffset = nextStart;
      endOffset = Number.isFinite(nextEnd) ? nextEnd : Math.min(total, startOffset + chunk.length);
    }
    const finish = await graphPost(`/${page.id}/videos`, page.accessToken, {
      upload_phase: 'finish', upload_session_id: sessionId, description: caption, title,
    });
    if (finish.success === false) throw { status: 502, message: 'Facebook ne upload finish reject kar diya.' };
  }
  if (!videoId) throw { status: 502, error: 'meta_error', message: 'Facebook videoId nahi mila.' };
  return {
    videoId: String(videoId),
    url: `https://www.facebook.com/${page.id}/videos/${videoId}`,
    note: 'Video Facebook par process ho rahi hai, kuch minute lag sakte hain.',
  };
}

// --- Instagram ---------------------------------------------------------------
export async function publishInstagram({ page, igId, videoUrl, caption, containerId }) {
  let creationId = containerId || null;
  if (!creationId) {
    const container = await graphPost(`/${igId}/media`, page.accessToken, {
      media_type: 'REELS', video_url: videoUrl, caption, share_to_feed: 'true',
    });
    creationId = container.id;
    if (!creationId) throw { status: 502, message: 'Instagram container nahi bana.' };
  }
  const deadline = Date.now() + IG_POLL_MAX_MS;
  for (;;) {
    const status = await graphGet(`/${creationId}?fields=status_code,status`, page.accessToken);
    const code = status.status_code;
    if (code === 'FINISHED') break;
    if (code === 'ERROR' || code === 'EXPIRED') {
      throw {
        status: 502, error: 'instagram_processing_failed',
        message: safeMessage(status.status, 'Instagram video process nahi kar saka. video_url public aur sahi format mein hona chahiye.'),
      };
    }
    if (Date.now() >= deadline) {
      return { processing: true, containerId: creationId, statusCode: code || 'IN_PROGRESS' };
    }
    await new Promise((resolve) => setTimeout(resolve, IG_POLL_INTERVAL_MS));
  }
  const published = await graphPost(`/${igId}/media_publish`, page.accessToken, { creation_id: creationId });
  const mediaId = published.id;
  let permalink = null;
  if (mediaId) {
    const info = await graphGet(`/${mediaId}?fields=permalink`, page.accessToken).catch(() => null);
    permalink = info?.permalink || null;
  }
  return { processing: false, mediaId, permalink };
}
