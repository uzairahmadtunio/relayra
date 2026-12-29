// Single serverless function for Drive routes: /api/drive/{folders,scan}
import * as drive from '../_drive.js';

export default async function handler(req, res) {
  const { action } = req.query || {};
  if (!['folders', 'scan'].includes(action) || typeof drive[action] !== 'function') {
    res.status(404).json({ error: 'not_found', message: 'Ye route maujood nahi.' });
    return;
  }
  return drive[action](req, res);
}
