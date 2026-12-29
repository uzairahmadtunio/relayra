// Single serverless function for all OAuth providers (Vercel Hobby limit).
// URLs unchanged: /api/auth/{google,meta,tiktok}/{start,callback,status,disconnect,session,signout}
import * as google from '../../_google-auth.js';
import * as meta from '../../_meta-auth.js';
import * as tiktok from '../../_tiktok-auth.js';

const PROVIDERS = { google, meta, tiktok };
const ACTIONS = ['start', 'callback', 'status', 'disconnect', 'session', 'signout'];

export default async function handler(req, res) {
  const { provider, action } = req.query || {};
  const mod = PROVIDERS[provider];
  if (!mod || !ACTIONS.includes(action) || typeof mod[action] !== 'function') {
    res.status(404).json({ error: 'not_found', message: 'Ye route maujood nahi.' });
    return;
  }
  return mod[action](req, res);
}
