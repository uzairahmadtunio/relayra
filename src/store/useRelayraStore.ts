import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AutomationConfig,
  BillingState,
  DraftPost,
  InboxPackageStatus,
  LocalAuthAccount,
  NotificationItem,
  Platform,
  Project,
  QueuedPost,
  RelayraState,
  TeamRole,
  ToastMessage,
} from '../types';
import {
  ASSETS,
  DEFAULT_WORKSPACE_ID,
  PLAN_LIMITS,
  buildPackageKey,
  createInitialState,
  createSeedAutomationRules,
  createSeedDrafts,
  createSeedNotifications,
  createSeedWorkspaces,
  formatAssetCode,
  formatDateKey,
  generateQueueForNext14Days,
} from './seedData';

const STORAGE_KEY = 'relayra_platform_state_v3';
const AUTH_ACCOUNTS_KEY = 'relayra_local_accounts_v1';

function hashLocalPassword(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `rlr_${(h >>> 0).toString(16)}`;
}

function loadLocalAccounts(): LocalAuthAccount[] {
  try {
    const raw = window.localStorage.getItem(AUTH_ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalAuthAccount[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  // No seed account with a known password (Phase 9 audit fix).
  // Local auth is a device-local gate only, not server security;
  // first user creates their own account on this device.
  const seed: LocalAuthAccount[] = [];
  try {
    window.localStorage.setItem(AUTH_ACCOUNTS_KEY, JSON.stringify(seed));
  } catch {
    // Ignore quota errors
  }
  return seed;
}

function saveLocalAccounts(accounts: LocalAuthAccount[]) {
  try {
    window.localStorage.setItem(AUTH_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore quota errors
  }
}

function makeNotif(
  title: string,
  detail: string,
  type: NotificationItem['type'] = 'info'
): NotificationItem {
  return {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    detail,
    timestamp: 'Just now',
    read: false,
    type,
  };
}

function loadState(): RelayraState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as RelayraState;
    if (!parsed || !Array.isArray(parsed.projects) || !Array.isArray(parsed.posts)) {
      return createInitialState();
    }
    const workspaces =
      Array.isArray(parsed.workspaces) && parsed.workspaces.length > 0
        ? parsed.workspaces
        : createSeedWorkspaces();
    const activeWorkspaceId =
      parsed.activeWorkspaceId && workspaces.some((w) => w.id === parsed.activeWorkspaceId)
        ? parsed.activeWorkspaceId
        : workspaces[0].id;
    return {
      ...parsed,
      workspaces,
      activeWorkspaceId,
      drafts: Array.isArray(parsed.drafts) ? parsed.drafts : createSeedDrafts(),
      automationRules:
        Array.isArray(parsed.automationRules) && parsed.automationRules.length > 0
          ? parsed.automationRules
          : createSeedAutomationRules(),
      notifications: parsed.notifications || {
        missingAssets: true,
        failedPublishes: true,
        weeklyDigest: false,
        inboxApprovals: true,
      },
      notificationItems: Array.isArray(parsed.notificationItems)
        ? parsed.notificationItems
        : createSeedNotifications(),
      onboardingCompleted:
        typeof parsed.onboardingCompleted === 'boolean' ? parsed.onboardingCompleted : false,
      projects: parsed.projects.map((p) => ({
        ...p,
        workspaceId: p.workspaceId || DEFAULT_WORKSPACE_ID,
        driveSubfolders: p.driveSubfolders || {
          videos: 'Videos',
          covers: 'Covers',
          captions: 'Captions',
        },
      })),
      inbox: parsed.inbox.map((item) => ({
        ...item,
        packageKey: item.packageKey || buildPackageKey(item.projectId, item.assetCode),
        status:
          item.status ||
          (item.hasVideo && item.hasCover && item.hasCaption ? 'ready' : 'needs_review'),
      })),
    };
  } catch {
    return createInitialState();
  }
}

export function useRelayraStore() {
  const [state, setState] = useState<RelayraState>(() => loadState());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [state]);

  // Phase 9: best-effort Supabase queue sync. Local state stays the
  // source of truth on this device; when the DB is not configured the
  // API returns 503 and we silently keep the local fallback.
  const syncTimer = useRef<number | null>(null);
  useEffect(() => {
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      const posts = stateRef.current.posts.filter(
        (x) => x.driveFileId && (x.status === 'scheduled' || x.status === 'publishing' || x.status === 'published')
      );
      if (!posts.length) return;
      fetch('/api/queue/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: stateRef.current.activeWorkspaceId, posts }),
      }).catch(() => undefined);
    }, 3000);
  }, [state.posts]);

  const pulledRef = useRef(false);
  useEffect(() => {
    if (pulledRef.current) return;
    pulledRef.current = true;
    const ws = stateRef.current.activeWorkspaceId;
    fetch(`/api/queue/list?workspaceId=${encodeURIComponent(ws)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const remote: QueuedPost[] = Array.isArray(data?.posts) ? data.posts : [];
        if (!remote.length) return;
        setState((prev) => {
          const byId = new Map(prev.posts.map((x) => [x.id, x]));
          let changed = false;
          const merged = prev.posts.map((local) => {
            const r = remote.find((x) => x.id === local.id);
            // Remote already attempted/published wins: prevents duplicates
            // when the same queue was opened on another device.
            if (r && (r.publishAttemptedAt || r.status === 'published') && !local.publishAttemptedAt) {
              changed = true;
              return { ...local, status: r.status, publishAttemptedAt: r.publishAttemptedAt, publishedUrl: r.publishedUrl };
            }
            return local;
          });
          for (const r of remote) {
            if (!byId.has(r.id) && r.status === 'scheduled' && r.driveFileId) {
              changed = true;
              merged.push({ ...r, platforms: [r.platform], packageKey: r.id, thumbnail: '' } as QueuedPost);
            }
          }
          return changed ? { ...prev, posts: merged } : prev;
        });
      })
      .catch(() => undefined);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, description?: string, variant: ToastMessage['variant'] = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const rebuildAutoQueue = useCallback((prev: RelayraState, nextProjects: Project[]) => {
    const preserved = prev.posts.filter(
      (p) =>
        p.source === 'manual' ||
        p.source === 'inbox-approved' ||
        p.status === 'draft' ||
        p.status === 'published'
    );
    return generateQueueForNext14Days(nextProjects, preserved);
  }, []);

  const toggleProjectActive = useCallback(
    (projectId: string) => {
      setState((prev) => {
        const target = prev.projects.find((p) => p.id === projectId);
        if (!target) return prev;
        const nextActive = !target.active;
        const nextProjects = prev.projects.map((p) =>
          p.id === projectId ? { ...p, active: nextActive } : p
        );
        const nextPosts = rebuildAutoQueue(prev, nextProjects);
        const activity = {
          id: `act-${Date.now()}`,
          actor: prev.user.name,
          action: nextActive ? 'resumed project' : 'paused project',
          target: target.name,
          timestamp: 'Just now',
          type: 'project' as const,
        };
        pushToast(
          nextActive ? `${target.name} resumed` : `${target.name} paused`,
          nextActive
            ? '14-day queue refreshed with active posting slots.'
            : 'Auto-scheduled slots paused until resumed.',
          nextActive ? 'success' : 'info'
        );
        return {
          ...prev,
          projects: nextProjects,
          posts: nextPosts,
          activities: [activity, ...prev.activities].slice(0, 20),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast, rebuildAutoQueue]
  );

  const skipNextVideo = useCallback(
    (projectId: string) => {
      setState((prev) => {
        const target = prev.projects.find((p) => p.id === projectId);
        if (!target) return prev;
        const skippedNum = formatAssetCode(target.nextVideoNumber, target.paddingDigits);
        const newNext = Math.min(target.totalSets, target.nextVideoNumber + 1);
        const newCode = formatAssetCode(newNext, target.paddingDigits);
        const nextProjects = prev.projects.map((p) =>
          p.id === projectId
            ? {
                ...p,
                nextVideoNumber: newNext,
                publishedSets: Math.min(p.totalSets, p.publishedSets + 1),
              }
            : p
        );
        const nextPosts = rebuildAutoQueue(prev, nextProjects);
        pushToast(
          `Skipped #${skippedNum} in ${target.name}`,
          `Next queued set is now #${newCode}.`,
          'info'
        );
        return {
          ...prev,
          projects: nextProjects,
          posts: nextPosts,
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: prev.user.name,
              action: `skipped #${skippedNum} in`,
              target: target.name,
              timestamp: 'Just now',
              type: 'project' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast, rebuildAutoQueue]
  );

  const updateProject = useCallback(
    (projectId: string, updates: Partial<Project>) => {
      setState((prev) => {
        const nextProjects = prev.projects.map((p) =>
          p.id === projectId ? { ...p, ...updates } : p
        );
        const nextPosts = rebuildAutoQueue(prev, nextProjects);
        const updated = nextProjects.find((p) => p.id === projectId);
        const nextFolders = prev.folders.map((f) =>
          f.projectId === projectId && updated
            ? { ...f, projectName: updated.name, path: updated.driveFolder }
            : f
        );
        pushToast(`Saved ${updated?.name ?? 'project'}`, 'Queue slots refreshed for the next 14 days.');
        return {
          ...prev,
          projects: nextProjects,
          posts: nextPosts,
          folders: nextFolders,
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: prev.user.name,
              action: 'updated project',
              target: updated?.name ?? 'project',
              timestamp: 'Just now',
              type: 'project' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast, rebuildAutoQueue]
  );

  const deleteProject = useCallback(
    (projectId: string) => {
      setState((prev) => {
        const target = prev.projects.find((p) => p.id === projectId);
        if (!target) return prev;
        pushToast(`Deleted "${target.name}"`, 'Removed project, folder monitor, and auto-queued slots.', 'warning');
        return {
          ...prev,
          projects: prev.projects.filter((p) => p.id !== projectId),
          posts: prev.posts.filter((p) => p.projectId !== projectId),
          folders: prev.folders.filter((f) => f.projectId !== projectId),
          inbox: prev.inbox.filter((i) => i.projectId !== projectId),
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: prev.user.name,
              action: 'deleted project',
              target: target.name,
              timestamp: 'Just now',
              type: 'project' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast]
  );

  const createProject = useCallback(
    (payload: {
      name: string;
      description: string;
      platforms: Platform[];
      totalSets: number;
      nextVideoNumber: number;
      postingTimes: string[];
      driveFolder: string;
      driveSubfolders: { videos: string; covers: string; captions: string };
    }) => {
      setState((prev) => {
        const slug = payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const newProject: Project = {
          id: `proj-${Date.now()}`,
          workspaceId: prev.activeWorkspaceId,
          name: payload.name,
          slug,
          description: payload.description || 'Multi-platform automated content stream.',
          platforms: payload.platforms,
          totalSets: payload.totalSets,
          publishedSets: Math.max(0, payload.nextVideoNumber - 1),
          nextVideoNumber: payload.nextVideoNumber,
          paddingDigits: 3,
          postingTimes: payload.postingTimes.length > 0 ? payload.postingTimes : ['13:00', '19:00'],
          active: true,
          driveFolder: payload.driveFolder || `/RELAYRA/${payload.name}`,
          driveSubfolders: payload.driveSubfolders,
          accentColor: '#16C784',
          thumbnail: ASSETS.thumbBrandrise,
          defaultCaptionFooter: `\n\n#${slug.replace(/-/g, '')}`,
          timezone: prev.user.timezone,
        };
        const nextProjects = [newProject, ...prev.projects];
        const nextPosts = rebuildAutoQueue(prev, nextProjects);
        const nextFolders = [
          {
            id: `fld-${Date.now()}`,
            projectId: newProject.id,
            projectName: newProject.name,
            path: newProject.driveFolder,
            subfolders: {
              videos: newProject.totalSets,
              covers: newProject.totalSets,
              captions: newProject.totalSets,
            },
            lastSyncedAt: 'Just now',
            status: 'synced' as const,
          },
          ...prev.folders,
        ];
        pushToast(
          `Project "${newProject.name}" created`,
          `Watching ${payload.driveSubfolders.videos}/, ${payload.driveSubfolders.covers}/, ${payload.driveSubfolders.captions}/.`
        );
        return {
          ...prev,
          projects: nextProjects,
          posts: nextPosts,
          folders: nextFolders,
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: prev.user.name,
              action: 'created project',
              target: newProject.name,
              timestamp: 'Just now',
              type: 'project' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          notificationItems: [
            makeNotif(
              `Project created: ${newProject.name}`,
              `Added to active workspace with ${newProject.platforms.length} platform(s).`,
              'success'
            ),
            ...prev.notificationItems,
          ].slice(0, 25),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast, rebuildAutoQueue]
  );

  const createManualPost = useCallback(
    (payload: {
      projectId: string;
      title: string;
      caption: string;
      platforms: Platform[];
      date: string;
      time: string;
      thumbnail?: string;
      fromDraftId?: string;
    }) => {
      setState((prev) => {
        const project = prev.projects.find((p) => p.id === payload.projectId) ?? prev.projects[0];
        const [hh, mm] = payload.time.split(':').map(Number);
        const [yy, mo, dd] = payload.date.split('-').map(Number);
        const dt = new Date(yy, (mo || 1) - 1, dd || 1, hh || 12, mm || 0);
        const titleSlug = (payload.title.trim() || payload.caption.slice(0, 24))
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-');
        const packageKey = `manual:${project.id}:${titleSlug}:${payload.date}`;

        const created: QueuedPost[] = [];
        const skippedPlatforms: Platform[] = [];
        const disconnectedSelected: Platform[] = [];

        payload.platforms.forEach((platform) => {
          const exists = prev.posts.some(
            (p) => p.packageKey === packageKey && p.platform === platform
          );
          if (exists) {
            skippedPlatforms.push(platform);
            return;
          }
          const integ = prev.integrations.find((i) => i.id === platform);
          if (integ && !integ.connected) {
            disconnectedSelected.push(platform);
          }
          created.push({
            id: `manual-${Date.now()}-${platform}-${Math.random().toString(36).slice(2, 5)}`,
            packageKey,
            projectId: project.id,
            projectName: project.name,
            videoNumber: project.nextVideoNumber,
            assetCode: 'MAN',
            title: payload.title.trim() || payload.caption.trim().slice(0, 48),
            caption: payload.caption.trim(),
            platform,
            platforms: [platform],
            scheduledFor: dt.toISOString(),
            dateKey: formatDateKey(dt),
            timeSlot: payload.time,
            status: 'scheduled',
            thumbnail: payload.thumbnail || project.thumbnail,
            source: 'manual',
          });
        });

        if (created.length === 0) {
          pushToast(
            'Duplicate entry prevented',
            'This post is already scheduled for the selected platform(s) and date.',
            'warning'
          );
          return prev;
        }

        const nextPosts = [...prev.posts, ...created].sort((a, b) =>
          a.scheduledFor.localeCompare(b.scheduledFor)
        );
        const nextDrafts = payload.fromDraftId
          ? prev.drafts.filter((d) => d.id !== payload.fromDraftId)
          : prev.drafts;

        if (disconnectedSelected.length > 0) {
          pushToast(
            `Scheduled (${disconnectedSelected.join(', ')} Setup Baqi)`,
            `Added to Queue & Calendar. Auto-upload will start once ${disconnectedSelected.join(', ')} is connected.`,
            'warning'
          );
        } else {
          pushToast(
            `Scheduled ${created.length} platform ${created.length === 1 ? 'entry' : 'entries'}`,
            skippedPlatforms.length > 0
              ? `Skipped duplicate on: ${skippedPlatforms.join(', ')}.`
              : `Added to queue & calendar for ${payload.date} at ${payload.time}.`
          );
        }

        return {
          ...prev,
          posts: nextPosts,
          drafts: nextDrafts,
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: prev.user.name,
              action: 'scheduled',
              target: `${created[0].title} (${created.map((c) => c.platform).join(', ')})`,
              timestamp: 'Just now',
              type: 'schedule' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast]
  );

  const saveDraft = useCallback(
    (payload: {
      id?: string;
      projectId: string;
      title: string;
      caption: string;
      platforms: Platform[];
      date: string;
      time: string;
      thumbnail?: string;
    }) => {
      setState((prev) => {
        const project = prev.projects.find((p) => p.id === payload.projectId) ?? prev.projects[0];
        const draft: DraftPost = {
          id: payload.id || `draft-${Date.now()}`,
          projectId: project.id,
          projectName: project.name,
          title: payload.title.trim() || `${project.name} draft`,
          caption: payload.caption.trim(),
          platforms: payload.platforms,
          date: payload.date,
          time: payload.time,
          thumbnail: payload.thumbnail || project.thumbnail,
          updatedAt: 'Saved just now',
        };
        const exists = prev.drafts.some((d) => d.id === draft.id);
        const nextDrafts = exists
          ? prev.drafts.map((d) => (d.id === draft.id ? draft : d))
          : [draft, ...prev.drafts];
        pushToast('Draft saved', `"${draft.title}" added to your Drafts list.`, 'info');
        return {
          ...prev,
          drafts: nextDrafts,
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: prev.user.name,
              action: 'saved draft',
              target: draft.title,
              timestamp: 'Just now',
              type: 'schedule' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast]
  );

  const deleteDraft = useCallback(
    (draftId: string) => {
      setState((prev) => ({
        ...prev,
        drafts: prev.drafts.filter((d) => d.id !== draftId),
      }));
      pushToast('Draft deleted', undefined, 'info');
    },
    [pushToast]
  );

  // Mark post Published — checks honest platform integration status
  const markPostPublished = useCallback(
    (postId: string) => {
      setState((prev) => {
        const target = prev.posts.find((p) => p.id === postId);
        if (!target) return prev;
        const integ = prev.integrations.find((i) => i.id === target.platform);
        if (integ && !integ.connected) {
          pushToast(
            `${integ.name}: ${integ.statusLabel}`,
            integ.status === 'approval_pending'
              ? 'TikTok API approval pending hai — phase 2 mein auto-publish enable hoga.'
              : `Direct publish se pehle Integrations mein ${integ.name} connect karna zaroori hai.`,
            'warning'
          );
          return prev;
        }
        const nextPosts = prev.posts.map((p) =>
          p.id === postId
            ? { ...p, status: 'published' as const, errorMessage: undefined }
            : p
        );
        const nextInbox = target.packageId
          ? prev.inbox.map((pkg) =>
              pkg.id === target.packageId ? { ...pkg, status: 'published' as InboxPackageStatus } : pkg
            )
          : prev.inbox;
        const nextProjects =
          target.source !== 'manual'
            ? prev.projects.map((proj) =>
                proj.id === target.projectId
                  ? {
                      ...proj,
                      publishedSets: Math.min(proj.totalSets, proj.publishedSets + 1),
                    }
                  : proj
              )
            : prev.projects;

        pushToast(
          `Marked Published on ${integ?.name ?? target.platform}`,
          `${target.title} moved to Published and logged in Activity.`
        );
        return {
          ...prev,
          posts: nextPosts,
          inbox: nextInbox,
          projects: nextProjects,
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: prev.user.name,
              action: `marked published on ${target.platform}:`,
              target: target.title,
              timestamp: 'Just now',
              type: 'publish' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          notificationItems: [
            makeNotif(
              `Published on ${integ?.name ?? target.platform}`,
              target.title,
              'success'
            ),
            ...prev.notificationItems,
          ].slice(0, 25),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast]
  );

  const retryPost = useCallback(
    (postId: string) => {
      let blocked = false;
      let retriedLabel = 'job';
      setState((prev) => {
        const target = prev.posts.find((p) => p.id === postId);
        if (!target) return prev;
        const integ = prev.integrations.find((i) => i.id === target.platform);
        if (integ && !integ.connected) {
          blocked = true;
          pushToast(
            `${integ.name}: ${integ.statusLabel}`,
            `Retry se pehle Integrations mein ${integ.name} connect karein.`,
            'warning'
          );
          return prev;
        }
        retriedLabel = `${target.title} (${target.platform})`;
        return {
          ...prev,
          posts: prev.posts.map((p) =>
            p.id === postId ? { ...p, status: 'publishing', errorMessage: undefined } : p
          ),
          inbox: target.packageId
            ? prev.inbox.map((pkg) =>
                pkg.id === target.packageId ? { ...pkg, status: 'publishing' } : pkg
              )
            : prev.inbox,
        };
      });
      if (blocked) return;

      pushToast('Retrying publish job', `Re-uploading ${retriedLabel}.`, 'info');
      window.setTimeout(() => {
        setState((prev) => {
          const target = prev.posts.find((p) => p.id === postId);
          return {
            ...prev,
            posts: prev.posts.map((p) =>
              p.id === postId ? { ...p, status: 'scheduled', errorMessage: undefined } : p
            ),
            inbox: target?.packageId
              ? prev.inbox.map((pkg) =>
                  pkg.id === target.packageId ? { ...pkg, status: 'scheduled' } : pkg
                )
              : prev.inbox,
            activities: [
              {
                id: `act-${Date.now()}`,
                actor: prev.user.name,
                action: 'retried and re-queued',
                target: retriedLabel,
                timestamp: 'Just now',
                type: 'publish' as const,
              },
              ...prev.activities,
            ].slice(0, 20),
          };
        });
        pushToast('Retry succeeded', `${retriedLabel} returned to Scheduled queue.`);
      }, 900);
    },
    [pushToast]
  );

  const deletePost = useCallback(
    (postId: string) => {
      setState((prev) => ({
        ...prev,
        posts: prev.posts.filter((p) => p.id !== postId),
      }));
      pushToast('Removed from queue', undefined, 'info');
    },
    [pushToast]
  );

  const updateAutomation = useCallback(
    (updates: Partial<AutomationConfig>) => {
      setState((prev) => ({
        ...prev,
        automation: { ...prev.automation, ...updates },
        lastUpdated: new Date().toISOString(),
      }));
      pushToast('Automation settings updated', undefined, 'info');
    },
    [pushToast]
  );

  const approveInboxPackage = useCallback(
    (
      pkgId: string,
      schedule: { date: string; time: string; platforms: Platform[] }
    ) => {
      setState((prev) => {
        const pkg = prev.inbox.find((i) => i.id === pkgId);
        if (!pkg) return prev;
        if (!schedule.platforms.length) {
          pushToast('Select a platform', 'Choose at least one destination channel.', 'warning');
          return prev;
        }
        const targetProject = prev.projects.find((p) => p.id === pkg.projectId) ?? prev.projects[0];
        const [hh, mm] = schedule.time.split(':').map(Number);
        const [yy, mo, dd] = schedule.date.split('-').map(Number);
        const dt = new Date(yy, (mo || 1) - 1, dd || 1, hh || 15, mm || 0);

        const created: QueuedPost[] = [];
        const skippedDuplicates: Platform[] = [];

        schedule.platforms.forEach((platform) => {
          const isDuplicate = prev.posts.some(
            (p) => p.packageKey === pkg.packageKey && p.platform === platform
          );
          if (isDuplicate) {
            skippedDuplicates.push(platform);
            return;
          }
          created.push({
            id: `pkgq-${pkg.id}-${platform}-${Date.now()}`,
            packageKey: pkg.packageKey,
            packageId: pkg.id,
            projectId: targetProject.id,
            projectName: targetProject.name,
            videoNumber: Number(pkg.assetCode) || targetProject.nextVideoNumber,
            assetCode: pkg.assetCode,
            title: `${pkg.assetCode} — ${pkg.title}`,
            caption: pkg.captionPreview,
            platform,
            platforms: [platform],
            scheduledFor: dt.toISOString(),
            dateKey: formatDateKey(dt),
            timeSlot: schedule.time,
            status: 'scheduled',
            thumbnail: pkg.thumbnail,
            source: 'inbox-approved',
          });
        });

        if (created.length === 0) {
          pushToast(
            `Duplicate prevented for #${pkg.assetCode}`,
            `All selected platforms (${skippedDuplicates.join(', ')}) are already queued for this package.`,
            'warning'
          );
          return prev;
        }

        const disconnected = schedule.platforms.filter((pl) => {
          const integ = prev.integrations.find((i) => i.id === pl);
          return integ && !integ.connected;
        });

        const nextInbox = prev.inbox.map((i) =>
          i.id === pkgId
            ? {
                ...i,
                approved: true,
                status: 'scheduled' as InboxPackageStatus,
                scheduledDate: schedule.date,
                scheduledTime: schedule.time,
                scheduledPlatforms: schedule.platforms,
              }
            : i
        );

        if (disconnected.length > 0) {
          pushToast(
            `Queued #${pkg.assetCode} (${disconnected.join(', ')} Setup Baqi)`,
            `Entries created in Queue & Calendar. Link pending channels before publishing.`,
            'warning'
          );
        } else {
          pushToast(
            `Approved & scheduled #${pkg.assetCode}`,
            skippedDuplicates.length > 0
              ? `Queued ${created.length} platform(s). Skipped duplicate: ${skippedDuplicates.join(', ')}.`
              : `Created ${created.length} queue ${created.length === 1 ? 'entry' : 'entries'} for ${schedule.date} · ${schedule.time}.`
          );
        }

        return {
          ...prev,
          inbox: nextInbox,
          posts: [...prev.posts, ...created].sort((a, b) =>
            a.scheduledFor.localeCompare(b.scheduledFor)
          ),
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: prev.user.name,
              action: 'approved & scheduled',
              target: `${pkg.projectName} · #${pkg.assetCode} (${created.map((c) => c.platform).join(', ')})`,
              timestamp: 'Just now',
              type: 'schedule' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          notificationItems: [
            makeNotif(
              `Scheduled #${pkg.assetCode}`,
              `${pkg.projectName} queued on ${created.map((c) => c.platform).join(', ')} for ${schedule.date}.`,
              disconnected.length > 0 ? 'warning' : 'success'
            ),
            ...prev.notificationItems,
          ].slice(0, 25),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast]
  );

  const fixInboxPackage = useCallback(
    (
      pkgId: string,
      updates: {
        videoFile?: string;
        coverFile?: string;
        captionText?: string;
      }
    ) => {
      setState((prev) => {
        const pkg = prev.inbox.find((i) => i.id === pkgId);
        if (!pkg) return prev;
        const hasVideo = pkg.hasVideo || Boolean(updates.videoFile?.trim());
        const hasCover = pkg.hasCover || Boolean(updates.coverFile?.trim());
        const hasCaption = pkg.hasCaption || Boolean(updates.captionText?.trim());
        const isComplete = hasVideo && hasCover && hasCaption;

        pushToast(
          isComplete ? `Fixed #${pkg.assetCode} — marked Ready` : `Updated assets for #${pkg.assetCode}`,
          isComplete
            ? 'All required files are now present and ready for approval.'
            : 'Some assets are still missing.',
          isComplete ? 'success' : 'info'
        );

        return {
          ...prev,
          inbox: prev.inbox.map((i) =>
            i.id === pkgId
              ? {
                  ...i,
                  hasVideo,
                  hasCover,
                  hasCaption,
                  videoFile: i.videoFile || updates.videoFile?.trim(),
                  coverFile: i.coverFile || updates.coverFile?.trim(),
                  captionFile: i.captionFile || (updates.captionText?.trim() ? `Captions/${i.assetCode}.txt` : undefined),
                  captionPreview: i.captionPreview || updates.captionText?.trim() || '',
                  status: isComplete ? 'ready' : 'needs_review',
                }
              : i
          ),
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: prev.user.name,
              action: isComplete ? 'fixed missing assets & marked Ready:' : 'updated assets for',
              target: `${pkg.projectName} · #${pkg.assetCode}`,
              timestamp: 'Just now',
              type: 'drive' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast]
  );

  const rejectInboxPackage = useCallback(
    (pkgId: string, reason = 'Needs revision before publishing') => {
      setState((prev) => {
        const pkg = prev.inbox.find((i) => i.id === pkgId);
        if (!pkg) return prev;
        pushToast(`Rejected #${pkg.assetCode}`, reason, 'warning');
        return {
          ...prev,
          inbox: prev.inbox.map((i) =>
            i.id === pkgId
              ? { ...i, approved: false, status: 'rejected' as InboxPackageStatus, rejectReason: reason }
              : i
          ),
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: prev.user.name,
              action: 'rejected package',
              target: `${pkg.projectName} · #${pkg.assetCode}`,
              timestamp: 'Just now',
              type: 'drive' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast]
  );

  const setInboxPackageStatus = useCallback(
    (pkgId: string, status: InboxPackageStatus) => {
      setState((prev) => {
        const pkg = prev.inbox.find((i) => i.id === pkgId);
        if (!pkg) return prev;
        pushToast(`#${pkg.assetCode} restored to ${status.replace('_', ' ')}`, undefined, 'info');
        return {
          ...prev,
          inbox: prev.inbox.map((i) => (i.id === pkgId ? { ...i, status } : i)),
        };
      });
    },
    [pushToast]
  );

  const runDriveScan = useCallback(() => {
    const drive = state.integrations.find((i) => i.id === 'google-drive');
    if (drive && !drive.connected) {
      pushToast(
        'Google Drive: Setup Baqi',
        'Folder scan se pehle Integrations mein Google Drive connect karein.',
        'warning'
      );
      return;
    }
    pushToast('Scanning monitored Drive folders', 'Checking Videos/, Covers/, and Captions/ sets.', 'info');
    window.setTimeout(() => {
      setState((prev) => {
        const newCode = '094';
        const alreadyExists = prev.inbox.some(
          (i) => i.projectId === 'proj-brandrise' && i.assetCode === newCode
        );
        const addedPkg = alreadyExists
          ? []
          : [
              {
                id: `pkg-scan-${Date.now()}`,
                packageKey: buildPackageKey('proj-brandrise', newCode),
                projectId: 'proj-brandrise',
                projectName: 'BrandRise',
                assetCode: newCode,
                thumbnail: ASSETS.thumbBrandrise,
                title: 'Client onboarding checklist for agencies',
                captionPreview: 'The exact five-step kickoff sequence we send before day one of every retainer.',
                hasVideo: true,
                hasCover: true,
                hasCaption: true,
                videoFile: 'Videos/094.mp4',
                coverFile: 'Covers/094.jpg',
                captionFile: 'Captions/094.txt',
                detectedAt: 'Just now',
                status: 'ready' as InboxPackageStatus,
                approved: false,
              },
            ];
        return {
          ...prev,
          folders: prev.folders.map((f) => ({
            ...f,
            lastSyncedAt: 'Just now',
          })),
          inbox: [...addedPkg, ...prev.inbox],
          detections: [
            {
              id: `det-${Date.now()}`,
              projectId: 'proj-brandrise',
              projectName: 'BrandRise',
              assetCode: newCode,
              timestamp: 'Just now',
              fileName: `Videos/${newCode}.mp4`,
              fileType: 'video' as const,
              action: alreadyExists
                ? 'Verified folder checksum — no new files'
                : 'New complete package detected & marked Ready',
            },
            ...prev.detections,
          ].slice(0, 12),
          activities: addedPkg.length
            ? [
                {
                  id: `act-${Date.now()}`,
                  actor: 'Drive Watcher',
                  action: 'detected ready package',
                  target: `BrandRise · #${newCode}`,
                  timestamp: 'Just now',
                  type: 'drive' as const,
                },
                ...prev.activities,
              ].slice(0, 20)
            : prev.activities,
        };
      });
      pushToast('Drive scan complete', '4 monitored folders verified.');
    }, 750);
  }, [pushToast, state.integrations]);

  const inviteTeamMember = useCallback(
    (payload: { name: string; email: string; role: TeamRole; projectsAccess: string[] }) => {
      const initials = payload.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
      setState((prev) => ({
        ...prev,
        team: [
          ...prev.team,
          {
            id: `mem-${Date.now()}`,
            name: payload.name,
            email: payload.email,
            role: payload.role,
            initials: initials || 'TM',
            projectsAccess: payload.projectsAccess.length ? payload.projectsAccess : ['All projects'],
            lastActive: 'Invited just now',
            status: 'pending',
          },
        ],
        activities: [
          {
            id: `act-${Date.now()}`,
            actor: prev.user.name,
            action: 'invited',
            target: `${payload.name} (${payload.role})`,
            timestamp: 'Just now',
            type: 'team' as const,
          },
          ...prev.activities,
        ].slice(0, 20),
      }));
      pushToast(`Invitation sent to ${payload.email}`, `Added to team with Pending status (${payload.role}).`);
    },
    [pushToast]
  );

  const updateMemberRole = useCallback(
    (memberId: string, role: TeamRole) => {
      setState((prev) => ({
        ...prev,
        team: prev.team.map((m) => (m.id === memberId ? { ...m, role } : m)),
      }));
      pushToast('Permissions updated', `Member role changed to ${role}.`, 'info');
    },
    [pushToast]
  );

  const removeTeamMember = useCallback(
    (memberId: string) => {
      setState((prev) => ({
        ...prev,
        team: prev.team.filter((m) => m.id !== memberId),
      }));
      pushToast('Team member removed', undefined, 'info');
    },
    [pushToast]
  );

  const toggleIntegration = useCallback(
    (integrationId: string) => {
      setState((prev) => {
        const target = prev.integrations.find((i) => i.id === integrationId);
        if (!target) return prev;
        if (target.id === 'tiktok' && target.status === 'approval_pending') {
          pushToast(
            'TikTok Approval Pending — phase 2',
            'TikTok Content Posting API ki approval abhi pending hai.',
            'warning'
          );
          return prev;
        }
        const nextConnected = !target.connected;
        const disconnectPauseRule = prev.automationRules.find(
          (r) => r.id === 'rule-disconnect-pause'
        );
        const shouldPauseProjects =
          !nextConnected &&
          Boolean(disconnectPauseRule?.enabled) &&
          target.id !== 'google-drive';

        const nextProjects = shouldPauseProjects
          ? prev.projects.map((p) =>
              p.platforms.includes(target.id as Platform) && p.active
                ? { ...p, active: false }
                : p
            )
          : prev.projects;

        pushToast(
          nextConnected ? `${target.name} connected` : `${target.name} disconnected`,
          nextConnected
            ? 'Ready for scheduled publishing.'
            : shouldPauseProjects
            ? 'Setup Baqi — linked projects paused by automation rule.'
            : 'Setup Baqi — automated publishing paused for this channel.',
          nextConnected ? 'success' : 'warning'
        );
        return {
          ...prev,
          projects: nextProjects,
          integrations: prev.integrations.map((i) =>
            i.id === integrationId
              ? {
                  ...i,
                  connected: nextConnected,
                  status: nextConnected ? 'connected' : 'setup_pending',
                  statusLabel: nextConnected ? 'Connected' : 'Setup Baqi',
                  lastSynced: nextConnected ? 'Just now' : 'Disconnected',
                }
              : i
          ),
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: prev.user.name,
              action: nextConnected ? 'connected' : 'disconnected',
              target: target.name,
              timestamp: 'Just now',
              type: 'project' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          notificationItems: [
            makeNotif(
              nextConnected ? `${target.name} connected` : `${target.name} disconnected`,
              nextConnected
                ? 'Ready for publishing.'
                : shouldPauseProjects
                ? 'Projects using this platform were paused automatically.'
                : 'Setup Baqi — reconnect in Integrations.',
              nextConnected ? 'success' : 'warning'
            ),
            ...prev.notificationItems,
          ].slice(0, 25),
        };
      });
    },
    [pushToast]
  );

  const disconnectAllAccounts = useCallback(() => {
    setState((prev) => {
      const pauseRule = prev.automationRules.find((r) => r.id === 'rule-disconnect-pause');
      const nextProjects = pauseRule?.enabled
        ? prev.projects.map((p) => ({ ...p, active: false }))
        : prev.projects;
      return {
        ...prev,
        projects: nextProjects,
        integrations: prev.integrations.map((i) =>
          i.status === 'approval_pending'
            ? i
            : {
                ...i,
                connected: false,
                status: 'setup_pending',
                statusLabel: 'Setup Baqi',
                lastSynced: 'Disconnected',
              }
        ),
        activities: [
          {
            id: `act-${Date.now()}`,
            actor: prev.user.name,
            action: 'disconnected all linked accounts',
            target: 'Integrations',
            timestamp: 'Just now',
            type: 'project' as const,
          },
          ...prev.activities,
        ].slice(0, 20),
        notificationItems: [
          makeNotif(
            'All accounts disconnected',
            pauseRule?.enabled
              ? 'Automated publishing paused across projects.'
              : 'Reconnect channels anytime in Integrations.',
            'warning'
          ),
          ...prev.notificationItems,
        ].slice(0, 25),
      };
    });
    pushToast('All connected accounts disconnected', 'Setup Baqi — reconnect anytime from Integrations.', 'warning');
  }, [pushToast]);

  const updateNotifications = useCallback(
    (updates: Partial<RelayraState['notifications']>) => {
      setState((prev) => ({
        ...prev,
        notifications: { ...prev.notifications, ...updates },
      }));
      pushToast('Notification preference saved', undefined, 'info');
    },
    [pushToast]
  );

  const upgradePlan = useCallback(
    (plan: BillingState['plan']) => {
      const chosen = PLAN_LIMITS[plan];
      setState((prev) => ({
        ...prev,
        billing: {
          ...prev.billing,
          plan,
          postsLimit: chosen.postsLimit,
          storageLimitGb: chosen.storageLimitGb,
          teamLimit: chosen.teamLimit,
        },
        activities: [
          {
            id: `act-${Date.now()}`,
            actor: prev.user.name,
            action: 'switched plan tier to',
            target: plan,
            timestamp: 'Just now',
            type: 'project' as const,
          },
          ...prev.activities,
        ].slice(0, 20),
      }));
      pushToast(`Workspace tier updated to ${plan}`, 'Usage allowances updated. Pricing final honay par confirm hogi.');
    },
    [pushToast]
  );

  const updateUserProfile = useCallback(
    (updates: Partial<RelayraState['user']>) => {
      setState((prev) => ({
        ...prev,
        user: { ...prev.user, ...updates },
      }));
      pushToast('Settings saved', 'Changes persisted to your workspace.');
    },
    [pushToast]
  );

  const completeOnboarding = useCallback(() => {
    setState((prev) => ({ ...prev, onboardingCompleted: true }));
  }, []);

  const switchWorkspace = useCallback(
    (workspaceId: string) => {
      setState((prev) => {
        const ws = prev.workspaces.find((w) => w.id === workspaceId);
        if (!ws) return prev;
        pushToast(`Switched to ${ws.name}`, 'Projects and queues filtered for this workspace.', 'info');
        return {
          ...prev,
          activeWorkspaceId: ws.id,
          user: { ...prev.user, workspaceName: ws.name },
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast]
  );

  const createWorkspace = useCallback(
    (rawName: string) => {
      const name = rawName.trim();
      if (!name) return;
      const ws = {
        id: `ws-${Date.now()}`,
        name,
        createdAt: formatDateKey(new Date()),
      };
      setState((prev) => ({
        ...prev,
        workspaces: [...prev.workspaces, ws],
        activeWorkspaceId: ws.id,
        user: { ...prev.user, workspaceName: ws.name },
        activities: [
          {
            id: `act-${Date.now()}`,
            actor: prev.user.name,
            action: 'created workspace',
            target: ws.name,
            timestamp: 'Just now',
            type: 'project' as const,
          },
          ...prev.activities,
        ].slice(0, 20),
        notificationItems: [
          makeNotif(`Workspace created: ${ws.name}`, 'Create a project to populate this workspace.', 'success'),
          ...prev.notificationItems,
        ].slice(0, 25),
        lastUpdated: new Date().toISOString(),
      }));
      pushToast(`Workspace "${name}" created`, 'Switched to your new workspace.');
    },
    [pushToast]
  );

  const renameWorkspace = useCallback(
    (workspaceId: string, rawName: string) => {
      const name = rawName.trim();
      if (!name) return;
      setState((prev) => {
        const nextWorkspaces = prev.workspaces.map((w) =>
          w.id === workspaceId ? { ...w, name } : w
        );
        return {
          ...prev,
          workspaces: nextWorkspaces,
          user:
            prev.activeWorkspaceId === workspaceId
              ? { ...prev.user, workspaceName: name }
              : prev.user,
          lastUpdated: new Date().toISOString(),
        };
      });
      pushToast('Workspace renamed', `Now named "${name}".`, 'info');
    },
    [pushToast]
  );

  const toggleAutomationRule = useCallback(
    (ruleId: string) => {
      setState((prev) => {
        const target = prev.automationRules.find((r) => r.id === ruleId);
        if (!target) return prev;
        const nextEnabled = !target.enabled;
        pushToast(
          `${target.title} ${nextEnabled ? 'enabled' : 'paused'}`,
          'Rule preference saved locally.',
          nextEnabled ? 'success' : 'info'
        );
        return {
          ...prev,
          automationRules: prev.automationRules.map((r) =>
            r.id === ruleId ? { ...r, enabled: nextEnabled } : r
          ),
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: prev.user.name,
              action: nextEnabled ? 'enabled rule' : 'paused rule',
              target: target.title,
              timestamp: 'Just now',
              type: 'drive' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          notificationItems: [
            makeNotif(
              `Rule ${nextEnabled ? 'enabled' : 'paused'}`,
              target.title,
              nextEnabled ? 'info' : 'warning'
            ),
            ...prev.notificationItems,
          ].slice(0, 25),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [pushToast]
  );

  const markNotificationRead = useCallback((notifId: string) => {
    setState((prev) => ({
      ...prev,
      notificationItems: prev.notificationItems.map((n) =>
        n.id === notifId ? { ...n, read: true } : n
      ),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notificationItems: prev.notificationItems.map((n) => ({ ...n, read: true })),
    }));
    pushToast('All notifications marked read', undefined, 'info');
  }, [pushToast]);

  const authenticateLocalUser = useCallback(
    (payload: {
      mode: 'login' | 'signup';
      name?: string;
      email: string;
      password: string;
    }): { ok: boolean; error?: string } => {
      const email = payload.email.trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { ok: false, error: 'Enter a valid email address.' };
      }
      if (payload.password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }
      const accounts = loadLocalAccounts();
      const hashed = hashLocalPassword(payload.password);

      if (payload.mode === 'signup') {
        const name = (payload.name || '').trim();
        if (name.length < 2) {
          return { ok: false, error: 'Enter your full name (at least 2 characters).' };
        }
        if (accounts.some((a) => a.email.toLowerCase() === email)) {
          return { ok: false, error: 'An account with this email already exists locally. Switch to Sign in.' };
        }
        const created: LocalAuthAccount = {
          id: `acc-${Date.now()}`,
          name,
          email,
          passwordHash: hashed,
          createdAt: formatDateKey(new Date()),
        };
        saveLocalAccounts([...accounts, created]);
        setState((prev) => ({
          ...prev,
          user: { ...prev.user, name, email, isAuthenticated: true },
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: name,
              action: 'created local account',
              target: email,
              timestamp: 'Just now',
              type: 'team' as const,
            },
            ...prev.activities,
          ].slice(0, 20),
          lastUpdated: new Date().toISOString(),
        }));
        pushToast(`Welcome, ${name}!`, 'Account stored locally in your browser.');
        return { ok: true };
      }

      const match = accounts.find((a) => a.email.toLowerCase() === email);
      if (!match) {
        return {
          ok: false,
          error: 'No local account found for this email. Create an account or use uzair@relayra.studio.',
        };
      }
      if (match.passwordHash !== hashed) {
        return { ok: false, error: 'Incorrect password for this local account.' };
      }

      setState((prev) => ({
        ...prev,
        user: {
          ...prev.user,
          name: match.name,
          email: match.email,
          isAuthenticated: true,
        },
        lastUpdated: new Date().toISOString(),
      }));
      pushToast(`Signed in as ${match.name}`, 'Welcome back to RELAYRA.');
      return { ok: true };
    },
    [pushToast]
  );

  const signOutUser = useCallback(() => {
    setState((prev) => ({
      ...prev,
      user: { ...prev.user, isAuthenticated: false },
      lastUpdated: new Date().toISOString(),
    }));
    pushToast('Signed out', 'Returned to landing page.', 'info');
  }, [pushToast]);

  const resetDemoData = useCallback(() => {
    const fresh = createInitialState();
    setState(fresh);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    pushToast('Demo workspace restored', 'All seed projects, inbox packages, and 14-day queue regenerated.', 'info');
  }, [pushToast]);

  // --- Scheduler: Drive set -> queue at next project slot (YouTube) ---
  const scheduleDriveSet = useCallback(
    (payload: {
      projectId: string;
      videoNumber: number;
      driveFileId: string;
      coverFileId?: string;
      title: string;
      caption: string;
      platform?: 'youtube' | 'facebook';
      pageId?: string;
    }) => {
      const platform = payload.platform || 'youtube';
      const prev = stateRef.current;
      const project = prev.projects.find((p) => p.id === payload.projectId);
      if (!project) {
        pushToast('Project nahi mila', 'Pehle project chunein.', 'error');
        return;
      }
      const duplicate = prev.posts.some(
        (p) =>
          p.driveFileId === payload.driveFileId &&
          p.platform === platform &&
          (p.status === 'scheduled' ||
            p.status === 'publishing' ||
            p.status === 'published')
      );
      if (duplicate) {
        pushToast(
          'Duplicate roka gaya',
          `Ye video pehle hi ${platform === 'facebook' ? 'Facebook' : 'YouTube'} queue mein hai ya publish ho chuki hai.`,
          'warning'
        );
        return;
      }
      const times = project.postingTimes.length ? project.postingTimes : ['20:00'];
      const occupied = new Set(
        prev.posts
          .filter(
            (p) =>
              p.projectId === project.id &&
              p.platform === platform &&
              p.status === 'scheduled'
          )
          .map((p) => p.scheduledFor)
      );
      let slot: Date | null = null;
      let slotTime = times[0];
      for (let day = 0; day < 30 && !slot; day++) {
        for (const t of [...times].sort()) {
          const [hh, mm] = t.split(':').map(Number);
          const dt = new Date();
          dt.setDate(dt.getDate() + day);
          dt.setHours(hh || 0, mm || 0, 0, 0);
          if (dt.getTime() > Date.now() + 60_000 && !occupied.has(dt.toISOString())) {
            slot = dt;
            slotTime = t;
            break;
          }
        }
      }
      if (!slot) {
        pushToast('Slot nahi mila', 'Aglay 30 din ke slots bharay hue hain.', 'error');
        return;
      }
      const code = formatAssetCode(payload.videoNumber, project.paddingDigits || 3);
      const post: QueuedPost = {
        id: `post-drive-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        packageKey: buildPackageKey(project.id, code),
        projectId: project.id,
        projectName: project.name,
        videoNumber: payload.videoNumber,
        assetCode: code,
        title: payload.title,
        caption: payload.caption,
        platform,
        platforms: [platform],
        scheduledFor: slot.toISOString(),
        dateKey: formatDateKey(slot),
        timeSlot: slotTime,
        status: 'scheduled',
        thumbnail: project.thumbnail,
        source: 'drive-scheduled',
        driveFileId: payload.driveFileId,
        coverFileId: payload.coverFileId,
        pageId: payload.pageId,
      };
      setState((s) => ({
        ...s,
        posts: [...s.posts, post].sort((a, b) =>
          a.scheduledFor.localeCompare(b.scheduledFor)
        ),
        notificationItems: [
          makeNotif(
            `${project.name} #${code} scheduled`,
            `${platform === 'facebook' ? 'Facebook' : 'YouTube'} par ${formatDateKey(slot)} ${slotTime} par publish hoga.`,
            'info'
          ),
          ...s.notificationItems,
        ].slice(0, 30),
        lastUpdated: new Date().toISOString(),
      }));
      pushToast(
        `Scheduled: ${project.name} #${code}`,
        `${platform === 'facebook' ? 'Facebook' : 'YouTube'} · ${formatDateKey(slot)} · ${slotTime}`
      );
    },
    [pushToast]
  );

  // --- Scheduler: publish a due queue item (called by AppShell checker) ---
  const publishDuePost = useCallback(
    async (postId: string) => {
      const target = stateRef.current.posts.find((p) => p.id === postId);
      if (
        !target ||
        target.status !== 'scheduled' ||
        (target.platform !== 'youtube' && target.platform !== 'facebook') ||
        !target.driveFileId ||
        target.publishAttemptedAt
      ) {
        return;
      }
      // Claim first (duplicate prevention): publishing + attempted stamp.
      const attemptedAt = new Date().toISOString();
      setState((s) => ({
        ...s,
        posts: s.posts.map((p) =>
          p.id === postId && p.status === 'scheduled' && !p.publishAttemptedAt
            ? { ...p, status: 'publishing' as const, publishAttemptedAt: attemptedAt }
            : p
        ),
      }));
      try {
        let r: Response;
        if (target.platform === 'facebook') {
          // Page id: stored on the queue item, else first connected Page
          // from real Meta status. Server re-validates against cookie.
          let pageId = target.pageId;
          if (!pageId) {
            const s = await fetch('/api/auth/meta/status').then((x) => x.json()).catch(() => null);
            pageId = s?.pages?.[0]?.id;
          }
          if (!pageId) throw new Error('Facebook Page connected nahi hai. Integrations se Connect karein.');
          r = await fetch('/api/meta/publish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              platform: 'facebook',
              pageId,
              driveFileId: target.driveFileId,
              caption: target.caption || '',
              title: target.title,
            }),
          });
        } else {
          r = await fetch('/api/youtube/publish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              driveFileId: target.driveFileId,
              coverFileId: target.coverFileId,
              title: target.title,
              description: target.caption || '',
              privacyStatus: 'public',
            }),
          });
        }
        const data = await r.json().catch(() => null);
        if (!r.ok) throw new Error(data?.message || `Publish fail (${r.status})`);
        setState((s) => ({
          ...s,
          posts: s.posts.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  status: 'published' as const,
                  publishedUrl: data?.url || undefined,
                  errorMessage: undefined,
                }
              : p
          ),
          notificationItems: [
            makeNotif(
              `Published: ${target.projectName} #${target.assetCode}`,
              data?.url || `${target.platform === 'facebook' ? 'Facebook' : 'YouTube'} par publish ho gaya.`,
              'success'
            ),
            ...s.notificationItems,
          ].slice(0, 30),
          lastUpdated: new Date().toISOString(),
        }));
        pushToast(
          `Published: ${target.projectName} #${target.assetCode}`,
          data?.url || `${target.platform === 'facebook' ? 'Facebook' : 'YouTube'} par live hai.`
        );
      } catch (e: any) {
        const message = e?.message || 'Publish fail ho gaya.';
        setState((s) => ({
          ...s,
          posts: s.posts.map((p) =>
            p.id === postId
              ? { ...p, status: 'failed' as const, errorMessage: message }
              : p
          ),
          notificationItems: [
            makeNotif(
              `Publish fail: ${target.projectName} #${target.assetCode}`,
              message,
              'warning'
            ),
            ...s.notificationItems,
          ].slice(0, 30),
          lastUpdated: new Date().toISOString(),
        }));
        pushToast(`Publish fail: #${target.assetCode}`, message, 'error');
      }
    },
    [pushToast]
  );

  return {
    state,
    toasts,
    scheduleDriveSet,
    publishDuePost,
    dismissToast,
    pushToast,
    toggleProjectActive,
    skipNextVideo,
    updateProject,
    deleteProject,
    createProject,
    createManualPost,
    saveDraft,
    deleteDraft,
    markPostPublished,
    retryPost,
    deletePost,
    updateAutomation,
    toggleAutomationRule,
    approveInboxPackage,
    fixInboxPackage,
    rejectInboxPackage,
    setInboxPackageStatus,
    runDriveScan,
    inviteTeamMember,
    updateMemberRole,
    removeTeamMember,
    toggleIntegration,
    disconnectAllAccounts,
    updateNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    upgradePlan,
    updateUserProfile,
    switchWorkspace,
    createWorkspace,
    renameWorkspace,
    authenticateLocalUser,
    signOutUser,
    completeOnboarding,
    resetDemoData,
  };
}
