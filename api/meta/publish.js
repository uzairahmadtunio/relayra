import { metaConfigured, readMetaCookie, readMetaConnections, sendJson } from '../_meta.js';
import { validConnectionId } from '../_connections.js';
import { getGoogleAuth, isDriveId, requireSameOrigin, safeMessage } from '../_google.js';
import { publishFacebook, publishInstagram } from '../_publish.js';
import { mediaTokenConfigured, mediaUrlFor } from '../_media-token.js';
import { googleAccessFromStored, workspaceFromReq } from '../_tokens.js';

// POST { platform, pageId?/igId?, driveFileId?, videoUrl?, caption?, title?, containerId? }
// Engine: api/_publish.js (shared with cron). Target Page/IG resolved only
// from the connected cookie. Instagram needs a PUBLIC video_url.
export const config = { maxDuration: 300 };

const NUMERIC_ID_RE = /^\d{5,30}$/;

function isPublicHttpsUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && Boolean(u.hostname);
  } catch { return false; }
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
  const body0 = req.body || {};
  const wantedConnection = validConnectionId(body0.connectionId || '') || undefined;
  // Search the selected Meta login first; without one, find whichever
  // connected login owns the Page/IG (multi-account friendly).
  let data = readMetaCookie(req, wantedConnection);
  if (!wantedConnection && data) {
    const all = Object.values(readMetaConnections(req).connections);
    const owner = all.find((c) =>
      (body0.pageId && (c.pages || []).some((p) => String(p.id) === String(body0.pageId))) ||
      (body0.igId && (c.pages || []).some((p) => p.instagram && String(p.instagram.id) === String(body0.igId)))
    );
    if (owner) data = owner;
  }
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
      const google = driveFileId && !videoUrl ? await getGoogleAuth(req, res, validConnectionId(req.body?.driveConnectionId || '') || undefined) : null;
      const fb = await publishFacebook({
        page, videoUrl, driveFileId,
        googleAccessToken: google?.accessToken,
        caption: cleanCaption, title: cleanTitle,
      });
      const videoId = fb.videoId;
      if (!videoId) {
        return sendJson(res, 502, { error: 'meta_error', message: 'Facebook videoId nahi mila.' });
      }
      return sendJson(res, 200, {
        platform,
        videoId: String(videoId),
        url: fb.url,
        // file_url / resumable uploads process asynchronously on Facebook.
        note: fb.note,
      });
    }

    // Instagram: public videoUrl, OR a private Drive file via a temporary
    // signed RELAYRA stream URL (30 min, Drive permissions unchanged).
    let igVideoUrl = videoUrl;
    if (!containerId && !igVideoUrl && driveFileId) {
      const driveConnectionId = validConnectionId(req.body?.driveConnectionId || '') || undefined;
      const google = await getGoogleAuth(req, res, driveConnectionId);
      if (!google?.accessToken) {
        return sendJson(res, 401, {
          error: 'google_not_connected',
          message: 'Instagram publish ke liye Drive wala Google account connect karein.',
        });
      }
      if (!mediaTokenConfigured()) {
        return sendJson(res, 503, {
          error: 'media_url_not_configured',
          message: 'Temporary media URL ke liye server secret configured nahi hai.',
        });
      }
      const workspaceId = workspaceFromReq(req);
      const stored = await googleAccessFromStored(workspaceId, driveConnectionId);
      if (!stored?.accessToken) {
        return sendJson(res, 409, {
          error: 'google_reconnect_required',
          message: 'Google account ek dafa Integrations se dobara Connect karein taake Instagram ke liye temporary secure stream ban sake. Drive file public nahi hogi.',
        });
      }
      igVideoUrl = mediaUrlFor(req, { fileId: driveFileId, workspaceId, connectionId: driveConnectionId || '' });
    }
    if (!containerId && !igVideoUrl) {
      return sendJson(res, 400, {
        error: 'video_url_required',
        message: 'Instagram ke liye public videoUrl ya connected Drive file lazmi hai.',
      });
    }
    const result = await publishInstagram({ page,
      igId: String(igId),
      videoUrl: igVideoUrl,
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
