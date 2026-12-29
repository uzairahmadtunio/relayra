import { TOKEN_COOKIE, decrypt, parseCookies } from '../../_google.js';

export default function handler(req, res) {
  const cookies = parseCookies(req);
  const data = cookies[TOKEN_COOKIE] ? decrypt(cookies[TOKEN_COOKIE]) : null;
  if (!data) {
    res.status(200).json({ connected: false });
    return;
  }
  res.status(200).json({
    connected: true,
    email: data.email || null,
    channels: data.channels || [],
    driveUser: data.driveUser || null,
  });
}
