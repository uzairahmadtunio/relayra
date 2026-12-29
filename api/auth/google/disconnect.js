import { TOKEN_COOKIE, cookieHeader } from '../../_google.js';

export default function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method', message: 'Sirf POST.' });
    return;
  }
  res.setHeader('Set-Cookie', cookieHeader(TOKEN_COOKIE, '', 0));
  res.status(200).json({ connected: false });
}
