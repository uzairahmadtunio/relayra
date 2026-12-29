import { metaConfigured, readMetaCookie, sendJson } from '../../_meta.js';

export default function handler(req, res) {
  if (!metaConfigured()) {
    sendJson(res, 200, { configured: false, connected: false });
    return;
  }
  const data = readMetaCookie(req);
  if (!data || !data.userToken) {
    sendJson(res, 200, { configured: true, connected: false });
    return;
  }
  sendJson(res, 200, {
    configured: true,
    connected: true,
    user: data.user || null,
    pages: (data.pages || []).map((p) => ({ id: p.id, name: p.name })),
    instagram: (data.pages || [])
      .filter((p) => p.instagram)
      .map((p) => ({
        id: p.instagram.id,
        username: p.instagram.username || null,
        pageId: p.id,
        pageName: p.name,
      })),
  });
}
