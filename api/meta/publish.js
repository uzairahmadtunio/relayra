import { GRAPH, metaConfigured, readMetaCookie, sendJson } from '../_meta.js';
import { getGoogleAuth, isDriveId, requireSameOrigin, safeMessage } from '../_google.js';

// POST {
//   platform: 'facebook' | 'instagram',
//   pageId?,            // facebook: target Page id (must be in Meta cookie)
//   igId?,              // instagram: IG business account id (must be linked to a Page in cookie)
//   driveFileId?,       // facebook only: stream from Drive (Google must be connected)
//   videoUrl?,          // public https video URL (facebook file_url / instagram video_url)
//   caption?, title?,
//   containerId?,       // instagram only: resume polling/publishing an existing container
// }
//
// Facebook: videoUrl -> file_url upload; driveFileId -> Graph resumable
// upload (start/transfer/finish) streaming Drive chunks, no public URL needed.
// Instagram: Reels container needs a PUBLIC video_url — a private Drive file
// cannot be streamed to IG, so driveFileId alone is rejected honestly.
// Note: Vercel function time limits apply; very large files may time out.
export const config = { maxDuration: 300 };

const NUMERIC_ID_RE = /^\d{5,30}$/;
const IG_POLL_INTERVAL_MS = 5_000;
const IG_POLL_MAX_MS = 180_000;

function graphError(body, status, fallback) {
  return {
    status: status >= 400 && status < 600 ? status : 502,
    message: safeMessage(body?.error?.message, fallback),
    code: typeof body?.error?.code === 'number' ? body.error.code : undefined,
  };
}

// POST form fields to Graph. Token goes in the body, never in the URL,
// so it cannot leak into logs or error messages.
async function graphPost(path, token, fields) {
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
  if (!r.ok || json?.error) {
    throw graphError(json, r.status, `Meta request fail (${r.status}).`);
  }
  return json;
}

async function graphGet(path, token) {
  const r = await fetch(`${GRAPH}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const json = await r.json().catch(() => null);
  if (!r.ok || json?.error) {
    throw graphError(json, r.status, `Meta request fail (${r.status}).`);
  }
  return json;
}

function isPublicHttpsUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && Boolean(u.hostname);
  } catch {
    return false;
  }
}

// --- Facebook ---------------------------------------------------------------

async function publishFacebookByUrl(page, { videoUrl, caption, title }) {
  const json = await graphPost(`/${page.id}/videos`, page.accessToken, {
    file_url: videoUrl,
    description: caption,
    title,
  });
  return json.id;
}

async function publishFacebookFromDrive(req, res, page, { driveFileId, caption, title }) {
  const auth = await getGoogleAuth(req, res);
  if (!auth) {
    throw {
      status: 401,
      error: 'google_not_connected',
      message:
        'Drive se video bhejne ke liye Google account bhi connect hona chahiye, ya public videoUrl dein.',
    };
  }
  const metaRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?fields=id,name,mimeType,size`,
    { headers: { Authorization: `Bearer ${auth.accessToken}` } }
  );
  const meta = await metaRes.json().catch(() => null);
  if (!metaRes.ok) {
    throw {
      status: metaRes.status,
      message: safeMessage(meta?.error?.message, 'Drive file nahi mili.'),
    };
  }
  const total = Number(meta.size || 0);
  if (!total) {
    throw { status: 400, error: 'empty_file', message: 'Video file khaali hai.' };
  }

  // 1) Start resumable session — Graph tells us the chunk offsets.
  const start = await graphPost(`/${page.id}/videos`, page.accessToken, {
    upload_phase: 'start',
    file_size: total,
  });
  const sessionId = start.upload_session_id;
  const videoId = start.video_id;
  if (!sessionId || !videoId) {
    throw { status: 502, message: 'Facebook upload session nahi mila.' };
  }
  let startOffset = Number(start.start_offset || 0);
  let endOffset = Number(start.end_offset || 0);

  // 2) Stream Drive -> Facebook, honouring Graph's offset window each time.
  const driveRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${auth.accessToken}` } }
  );
  if (!driveRes.ok || !driveRes.body) {
    throw { status: 502, message: 'Drive se video download nahi hui.' };
  }
  const reader = driveRes.body.getReader();
  let buffer = Buffer.alloc(0);
  let bufferedFrom = 0; // absolute file offset of buffer[0]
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
    if (chunk.length === 0) {
      throw { status: 502, message: 'Drive stream waqt se pehle khatam ho gayi.' };
    }
    const form = new FormData();
    form.set('upload_phase', 'transfer');
    form.set('upload_session_id', sessionId);
    form.set('start_offset', String(startOffset));
    form.set(
      'video_file_chunk',
      new Blob([chunk], { type: meta.mimeType || 'video/mp4' }),
      meta.name || 'video.mp4'
    );
    form.set('access_token', page.accessToken);
    const r = await fetch(`${GRAPH}/${page.id}/videos`, { method: 'POST', body: form });
    const json = await r.json().catch(() => null);
    if (!r.ok || json?.error) {
      throw graphError(json, r.status, `Facebook chunk upload fail (${r.status}).`);
    }
    const nextStart = Number(json.start_offset);
    const nextEnd = Number(json.end_offset);
    if (!Number.isFinite(nextStart) || nextStart <= startOffset) {
      throw { status: 502, message: 'Facebook upload offset aage nahi barha.' };
    }
    // Drop bytes Graph no longer needs so memory stays bounded.
    buffer = buffer.subarray(nextStart - bufferedFrom);
    bufferedFrom = nextStart;
    startOffset = nextStart;
    endOffset = Number.isFinite(nextEnd) ? nextEnd : Math.min(total, startOffset + chunk.length);
  }

  // 3) Finish with caption/title.
  const finish = await graphPost(`/${page.id}/videos`, page.accessToken, {
    upload_phase: 'finish',
    upload_session_id: sessionId,
    description: caption,
    title,
  });
  if (finish.success === false) {
    throw { status: 502, message: 'Facebook ne upload finish reject kar diya.' };
  }
  return videoId;
}

// --- Instagram --------------------------------------------------------------

async function publishInstagram(page, { igId, videoUrl, caption, containerId }) {
  let creationId = containerId || null;
  if (!creationId) {
    const container = await graphPost(`/${igId}/media`, page.accessToken, {
      media_type: 'REELS',
      video_url: videoUrl,
      caption,
      share_to_feed: 'true',
    });
    creationId = container.id;
    if (!creationId) {
      throw { status: 502, message: 'Instagram container nahi bana.' };
    }
  }

  // Poll until IG finishes processing the video.
  const deadline = Date.now() + IG_POLL_MAX_MS;
  for (;;) {
    const status = await graphGet(
      `/${creationId}?fields=status_code,status`,
      page.accessToken
    );
    const code = status.status_code;
    if (code === 'FINISHED') break;
    if (code === 'ERROR' || code === 'EXPIRED') {
      throw {
        status: 502,
        error: 'instagram_processing_failed',
        message: safeMessage(
          status.status,
          'Instagram video process nahi kar saka. video_url public aur sahi format mein hona chahiye.'
        ),
      };
    }
    if (Date.now() >= deadline) {
      // Not a failure: caller can resume with the same containerId instead
      // of creating a duplicate container.
      return { processing: true, containerId: creationId, statusCode: code || 'IN_PROGRESS' };
    }
    await new Promise((resolve) => setTimeout(resolve, IG_POLL_INTERVAL_MS));
  }

  const published = await graphPost(`/${igId}/media_publish`, page.accessToken, {
    creation_id: creationId,
  });
  const mediaId = published.id;
  let permalink = null;
  if (mediaId) {
    const info = await graphGet(`/${mediaId}?fields=permalink`, page.accessToken).catch(
      () => null
    );
    permalink = info?.permalink || null;
  }
  return { processing: false, mediaId, permalink };
}

// --- Handler ----------------------------------------------------------------

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'method', message: 'Sirf POST.' });
  }
  if (!requireSameOrigin(req, res)) return;
  if (!metaConfigured()) {
    return sendJson(res, 503, {
      configured: false,
      error: 'meta_not_configured',
      message:
        'Meta app abhi setup nahi hua. META_APP_ID aur META_APP_SECRET dalne ke baad Facebook/Instagram publish hoga.',
    });
  }
  const data = readMetaCookie(req);
  if (!data || !data.userToken || !Array.isArray(data.pages)) {
    return sendJson(res, 401, {
      error: 'not_connected',
      message: 'Facebook/Instagram connect nahi hai. Pehle Integrations se Connect karein.',
    });
  }
  if (data.expiry && data.expiry < Date.now()) {
    return sendJson(res, 401, {
      error: 'meta_token_expired',
      message: 'Meta connection expire ho gaya hai. Integrations se dobara Connect karein.',
    });
  }

  const { platform, pageId, igId, driveFileId, videoUrl, caption, title, containerId } =
    req.body || {};

  if (platform !== 'facebook' && platform !== 'instagram') {
    return sendJson(res, 400, {
      error: 'invalid_platform',
      message: "platform 'facebook' ya 'instagram' hona chahiye.",
    });
  }
  if (
    (caption !== undefined && (typeof caption !== 'string' || caption.length > 5000)) ||
    (title !== undefined && (typeof title !== 'string' || title.length > 255))
  ) {
    return sendJson(res, 400, {
      error: 'invalid_fields',
      message: 'caption (max 5000) / title (max 255) sahi nahi hai.',
    });
  }
  if (platform === 'instagram' && typeof caption === 'string' && caption.length > 2200) {
    return sendJson(res, 400, {
      error: 'invalid_fields',
      message: 'Instagram caption max 2200 characters ho sakta hai.',
    });
  }
  if (driveFileId !== undefined && !isDriveId(driveFileId)) {
    return sendJson(res, 400, { error: 'invalid_file', message: 'driveFileId sahi nahi hai.' });
  }
  if (videoUrl !== undefined && !isPublicHttpsUrl(videoUrl)) {
    return sendJson(res, 400, {
      error: 'invalid_url',
      message: 'videoUrl public https URL hona chahiye.',
    });
  }
  if (containerId !== undefined && !NUMERIC_ID_RE.test(String(containerId))) {
    return sendJson(res, 400, { error: 'invalid_container', message: 'containerId sahi nahi hai.' });
  }

  // Resolve target Page (and its token) strictly from the connected cookie —
  // a caller can never publish to a Page they did not connect.
  let page = null;
  if (platform === 'facebook') {
    if (!NUMERIC_ID_RE.test(String(pageId || ''))) {
      return sendJson(res, 400, { error: 'invalid_page', message: 'pageId lazmi aur numeric hona chahiye.' });
    }
    page = data.pages.find((p) => String(p.id) === String(pageId));
    if (!page) {
      return sendJson(res, 403, {
        error: 'page_not_connected',
        message: 'Ye Page connected accounts mein nahi hai.',
      });
    }
  } else {
    if (!NUMERIC_ID_RE.test(String(igId || ''))) {
      return sendJson(res, 400, { error: 'invalid_ig', message: 'igId lazmi aur numeric hona chahiye.' });
    }
    page = data.pages.find((p) => p.instagram && String(p.instagram.id) === String(igId));
    if (!page) {
      return sendJson(res, 403, {
        error: 'ig_not_connected',
        message: 'Ye Instagram account connected Pages se linked nahi hai.',
      });
    }
  }
  if (!page.accessToken) {
    return sendJson(res, 401, {
      error: 'page_token_missing',
      message: 'Page token nahi mila. Integrations se dobara Connect karein.',
    });
  }

  const cleanCaption = typeof caption === 'string' ? caption : '';
  const cleanTitle = typeof title === 'string' && title.trim() ? title.trim() : undefined;

  try {
    if (platform === 'facebook') {
      if (!videoUrl && !driveFileId) {
        return sendJson(res, 400, {
          error: 'missing_source',
          message: 'videoUrl ya driveFileId mein se ek lazmi hai.',
        });
      }
      const videoId = videoUrl
        ? await publishFacebookByUrl(page, { videoUrl, caption: cleanCaption, title: cleanTitle })
        : await publishFacebookFromDrive(req, res, page, {
            driveFileId,
            caption: cleanCaption,
            title: cleanTitle,
          });
      if (!videoId) {
        return sendJson(res, 502, { error: 'meta_error', message: 'Facebook videoId nahi mila.' });
      }
      return sendJson(res, 200, {
        platform,
        videoId: String(videoId),
        url: `https://www.facebook.com/${page.id}/videos/${videoId}`,
        // file_url / resumable uploads process asynchronously on Facebook.
        note: 'Video Facebook par process ho rahi hai, kuch minute lag sakte hain.',
      });
    }

    // Instagram
    if (!containerId && !videoUrl) {
      return sendJson(res, 400, {
        error: 'video_url_required',
        message: driveFileId
          ? 'Instagram ko public video_url chahiye; private Drive file seedha nahi ja sakti. Public URL dein ya pehle Facebook/YouTube par publish karein.'
          : 'Instagram ke liye public videoUrl lazmi hai.',
      });
    }
    const result = await publishInstagram(page, {
      igId: String(igId),
      videoUrl,
      caption: cleanCaption,
      containerId: containerId ? String(containerId) : null,
    });
    if (result.processing) {
      return sendJson(res, 202, {
        platform,
        status: 'processing',
        containerId: result.containerId,
        statusCode: result.statusCode,
        message:
          'Instagram abhi video process kar raha hai. Thori dair baad isi containerId ke saath dobara call karein, naya container na banayein.',
      });
    }
    return sendJson(res, 200, {
      platform,
      mediaId: result.mediaId ? String(result.mediaId) : null,
      url: result.permalink,
    });
  } catch (e) {
    return sendJson(res, e.status || 502, {
      error: e.error || 'publish_error',
      message: safeMessage(e.message, 'Publish fail ho gaya.'),
      ...(e.code ? { code: e.code } : {}),
    });
  }
}
