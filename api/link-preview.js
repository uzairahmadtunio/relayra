// Fetch Open Graph metadata for a user-supplied link (composer preview).
// SSRF guard: http(s) only, no credentials, no private/loopback hosts.
const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal)$/i;
function isPrivateIp(host) {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224;
  }
  return host === '::1' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd');
}
function meta(html, names) {
  for (const n of names) {
    const re = new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]*content=["']([^"']*)["']`, 'i');
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${n}["']`, 'i');
    const m = html.match(re) || html.match(re2);
    if (m) return m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").slice(0, 300);
  }
  return undefined;
}
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });
  let url;
  try { url = new URL(new URL(req.url, 'https://relayra-kappa.vercel.app').searchParams.get('url') || ''); } catch { return res.status(400).json({ error: 'invalid_url' }); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      PRIVATE_HOST.test(url.hostname) || isPrivateIp(url.hostname)) {
    return res.status(400).json({ error: 'url_not_allowed' });
  }
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(url.toString(), {
      signal: ctrl.signal, redirect: 'follow',
      headers: { 'user-agent': 'RelayraLinkPreview/1.0', accept: 'text/html' },
    });
    clearTimeout(timer);
    if (!r.ok) return res.status(502).json({ error: 'fetch_failed', status: r.status });
    const html = (await r.text()).slice(0, 200000);
    const titleTag = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    let image = meta(html, ['og:image', 'twitter:image']);
    if (image) { try { image = new URL(image, url).toString(); } catch { image = undefined; } }
    return res.status(200).json({
      url: url.toString(),
      title: meta(html, ['og:title', 'twitter:title']) || (titleTag ? titleTag[1].trim().slice(0, 300) : undefined),
      description: meta(html, ['og:description', 'twitter:description', 'description']),
      image,
      siteName: meta(html, ['og:site_name']) || url.hostname,
    });
  } catch {
    return res.status(502).json({ error: 'fetch_failed' });
  }
};
