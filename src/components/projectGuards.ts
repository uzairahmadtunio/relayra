import type { ChannelBindings, Platform, Project, QueuedPost } from '../types';

// ChatGPT plan edge cases: one active project per destination by default;
// same Drive folder in two projects is warned/blocked (no shared-source mode
// in MVP). These pure helpers are enforced in the store (authoritative) and
// surfaced early in the wizard / project edit UI.

export interface DestinationConflict {
  platform: Platform;
  targetLabel: string;
  otherProjectName: string;
}

function destinationEntries(b?: ChannelBindings): { platform: Platform; key: string; label: string }[] {
  if (!b) return [];
  const out: { platform: Platform; key: string; label: string }[] = [];
  if (b.youtube?.channelId) out.push({ platform: 'youtube', key: `youtube:${b.youtube.channelId}`, label: b.youtube.channelTitle || b.youtube.channelId });
  if (b.facebook?.pageId) out.push({ platform: 'facebook', key: `facebook:${b.facebook.pageId}`, label: b.facebook.pageName || b.facebook.pageId });
  if (b.instagram?.igId) out.push({ platform: 'instagram', key: `instagram:${b.instagram.igId}`, label: `@${b.instagram.username || b.instagram.igId}` });
  if (b.tiktok?.openId) out.push({ platform: 'tiktok', key: `tiktok:${b.tiktok.openId}`, label: b.tiktok.username || b.tiktok.openId });
  return out;
}

export function findDestinationConflicts(
  projects: Project[],
  bindings: ChannelBindings | undefined,
  excludeProjectId?: string
): DestinationConflict[] {
  const mine = destinationEntries(bindings);
  if (!mine.length) return [];
  const conflicts: DestinationConflict[] = [];
  for (const p of projects) {
    if (p.id === excludeProjectId) continue;
    const theirs = new Map(destinationEntries(p.channelBindings).map((d) => [d.key, d]));
    for (const d of mine) {
      if (theirs.has(d.key)) {
        conflicts.push({ platform: d.platform, targetLabel: d.label, otherProjectName: p.name });
      }
    }
  }
  return conflicts;
}

export function normalizeDriveFolder(folder: string): string {
  return folder.trim().toLowerCase().replace(/\\/g, '/').replace(/\/{2,}/g, '/')
    .replace(/\s*\/\s*/g, '/').replace(/\/+$/, '').replace(/^\/+/, '');
}

/** Folder id from a raw id or a Drive URL (.../folders/<id>...), else ''. */
export function extractDriveFolderId(value: string): string {
  const v = (value || '').trim();
  const url = /\/folders\/([A-Za-z0-9_-]{10,})/.exec(v);
  if (url) return url[1];
  return /^[A-Za-z0-9_-]{20,}$/.test(v) ? v : '';
}

/** Same Drive folder (same account + folder id, or same normalized path). */
export function findDriveFolderConflict(
  projects: Project[],
  driveFolder: string,
  bindings: ChannelBindings | undefined,
  excludeProjectId?: string
): Project | null {
  const myPath = normalizeDriveFolder(driveFolder || '');
  const myFolderId = bindings?.drive?.folderId || extractDriveFolderId(driveFolder || '');
  const myConn = bindings?.drive?.connectionId || '';
  for (const p of projects) {
    if (p.id === excludeProjectId) continue;
    const otherFolderId = p.channelBindings?.drive?.folderId || extractDriveFolderId(p.driveFolder || '');
    const otherConn = p.channelBindings?.drive?.connectionId || '';
    // Drive folder ids are globally unique: same id = same folder,
    // even when reached through a different connected account.
    if (myFolderId && otherFolderId && myFolderId === otherFolderId) return p;
    const otherPath = normalizeDriveFolder(p.driveFolder || '');
    if (!myFolderId && !otherFolderId && myPath && otherPath && myPath === otherPath) {
      // Same path on a *different* Drive account is a different folder.
      if (myConn && otherConn && myConn !== otherConn) continue;
      return p;
    }
  }
  return null;
}

/** Human destination for a queue/calendar/library item: project → exact target. */
export function destinationLabel(post: QueuedPost, project?: Project): string {
  const b = project?.channelBindings;
  switch (post.platform) {
    case 'youtube':
      return b?.youtube?.channelTitle || (post.channelId ? `Channel ${post.channelId}` : 'YouTube (default channel)');
    case 'facebook':
      return b?.facebook?.pageName || (post.pageId ? `Page ${post.pageId}` : 'Facebook (default Page)');
    case 'instagram':
      return b?.instagram?.username ? `@${b.instagram.username}` : 'Instagram (default account)';
    case 'tiktok':
      return b?.tiktok?.username || 'TikTok (default account)';
    default:
      return post.platform;
  }
}

export function projectDestinationSummary(project: Project): string {
  const b = project.channelBindings;
  const parts: string[] = [];
  if (b?.youtube) parts.push(`YouTube: ${b.youtube.channelTitle}`);
  if (b?.facebook) parts.push(`Facebook: ${b.facebook.pageName}`);
  if (b?.instagram) parts.push(`Instagram: @${b.instagram.username}`);
  if (b?.tiktok) parts.push(`TikTok: ${b.tiktok.username}`);
  if (b?.drive) parts.push(`Drive: ${b.drive.accountLabel}${b.drive.folderName ? ` / ${b.drive.folderName}` : ''}`);
  return parts.join(' · ');
}

/** Projects that would stop publishing if this connection is disconnected. */
export function projectsUsingConnection(projects: Project[], connectionId: string): Project[] {
  return projects.filter((p) => {
    const b = p.channelBindings;
    if (!b) return false;
    return [b.youtube, b.facebook, b.instagram, b.tiktok, b.drive].some(
      (x) => x?.connectionId === connectionId
    );
  });
}
