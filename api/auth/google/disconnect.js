import { TOKEN_COOKIE, cookieHeader } from '../../_google.js';

export default function handler(req, res) {
  res.setHeader('Set-Cookie', cookieHeader(TOKEN_COOKIE, '', 0));
  res.status(200).json({ connected: false });
}
