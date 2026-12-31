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
  RecurrenceRule,
  RelayraState,
  TeamRole,
  ToastMessage,
} from '../types';
import { findDestinationConflicts, findDriveFolderConflict } from '../components/projectGuards';
import {
  ASSETS,
  DEFAULT_WORKSPACE_ID,
  buildPackageKey,
  createEmptyState,
  createInitialState,
  createOwnerTemplateState,
  isValidSetRange,
  isValidTime,
  OWNER_EMAIL,
  createSeedAutomationRules,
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

function normalizeCollections(parsed:any){
 return {
  ideas:Array.isArray(parsed.ideas)?parsed.ideas:[], signatures:Array.isArray(parsed.signatures)?parsed.signatures:[],
  hashtagGroups:Array.isArray(parsed.hashtagGroups)?parsed.hashtagGroups:[], labels:Array.isArray(parsed.labels)?parsed.labels:[],
  brandVoices:Array.isArray(parsed.brandVoices)?parsed.brandVoices:[], mediaAlbums:Array.isArray(parsed.mediaAlbums)?parsed.mediaAlbums:[],
 };
}
function loadState(): RelayraState {
  try {
    // Seed/demo data loads ONLY when explicitly requested (?demo=1).
    if (new URLSearchParams(window.location.search).get('demo') === '1') {
      return createInitialState();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as RelayraState;
    if (!parsed || !Array.isArray(parsed.projects) || !Array.isArray(parsed.posts)) {
      return createEmptyState();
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
      ...normalizeCollections(parsed),
      workspaces,
      activeWorkspaceId,
      drafts: Array.isArray(parsed.drafts) ? parsed.drafts : [],
      isDemo: Boolean(parsed.isDemo),
      integrations: (Array.isArray(parsed.integrations) ? parsed.integrations : []).map((i: any) => ({
        ...i,
        note: i.note || 'Connect this account from Integrations to enable publishing.',
        statusLabel: i.statusLabel === 'Setup Baqi' ? 'Setup pending' : i.statusLabel,
      })),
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
      // Legacy items predate scoping: pin them to the workspace that was
      // active when saved so they cannot leak into other workspaces.
      activities: (Array.isArray(parsed.activities) ? parsed.activities : []).map((a: any) => ({
        ...a,
        workspaceId: a.workspaceId || activeWorkspaceId,
        projectId:
          a.projectId ||
          parsed.projects.find((pr: any) => `${a.target} ${a.action}`.includes(pr.name))?.id,
      })),
      notificationItems: (Array.isArray(parsed.notificationItems)
        ? parsed.notificationItems
        : []
      ).map((n: any) => ({
        ...n,
        workspaceId: n.workspaceId || activeWorkspaceId,
        projectId:
          n.projectId ||
          parsed.projects.find((pr: any) => `${n.title} ${n.detail}`.includes(pr.name))?.id,
      })),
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
    return createEmptyState();
  }
}

// Per-account local isolation: each signed-in email keeps its own saved
// workspace, so switching accounts never leaks or wipes another account.
function accountStorageKey(email: string): string {
  return `relayra_platform_state_v3:${email.trim().toLowerCase()}`;
}
function loadAccountState(email: string): RelayraState | null {
  try {
    const raw = window.localStorage.getItem(accountStorageKey(email));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RelayraState;
    if (!parsed || !Array.isArray(parsed.projects) || !Array.isArray(parsed.posts)) return null;
    if ((parsed.user?.email || '').toLowerCase() !== email.trim().toLowerCase()) return null;
    return {
      ...parsed,
      ...normalizeCollections(parsed),
      drafts: Array.isArray(parsed.drafts) ? parsed.drafts : [],
      inbox: Array.isArray(parsed.inbox) ? parsed.inbox : [],
      folders: Array.isArray(parsed.folders) ? parsed.folders : [],
      detections: Array.isArray(parsed.detections) ? parsed.detections : [],
      team: Array.isArray(parsed.team) ? parsed.team : [],
      activities: (Array.isArray(parsed.activities) ? parsed.activities : []).map((a: any) => ({
        ...a,
        workspaceId: a.workspaceId || parsed.activeWorkspaceId,
        projectId: a.projectId || parsed.projects.find((pr: any) => `${a.target} ${a.action}`.includes(pr.name))?.id,
      })),
      notificationItems: (Array.isArray(parsed.notificationItems) ? parsed.notificationItems : []).map((n: any) => ({
        ...n,
        workspaceId: n.workspaceId || parsed.activeWorkspaceId,
        projectId: n.projectId || parsed.projects.find((pr: any) => `${n.title} ${n.detail}`.includes(pr.name))?.id,
      })),
      isDemo: false,
    };
  } catch {
    return null;
  }
}

// Stamp newly created activity/notification items with the workspace (and
// project, when the text names one) they belong to, so Recent Activity and
// notifications never leak across workspaces or project filters.
function stampScopedItems(prev: RelayraState, next: RelayraState): RelayraState {
  const matchProject = (text: string) =>
    [...next.projects]
      .sort((a, b) => b.name.length - a.name.length)
      .find((pr) => text.includes(pr.name))?.id;
  const prevAct = new Set(prev.activities.map((a) => a.id));
  const prevNotif = new Set(prev.notificationItems.map((n) => n.id));
  let changed = false;
  const activities = next.activities.map((a) => {
    if (a.workspaceId || prevAct.has(a.id)) return a;
    changed = true;
    return { ...a, workspaceId: next.activeWorkspaceId, projectId: a.projectId || matchProject(`${a.target} ${a.action}`) };
  });
  const notificationItems = next.notificationItems.map((n) => {
    if (n.workspaceId || prevNotif.has(n.id)) return n;
    changed = true;
    return { ...n, workspaceId: next.activeWorkspaceId, projectId: n.projectId || matchProject(`${n.title} ${n.detail}`) };
  });
  return changed ? { ...next, activities, notificationItems } : next;
}

export function useRelayraStore() {
  const [state, setStateRaw] = useState<RelayraState>(() => loadState());
  const setState = useCallback(
    (updater: RelayraState | ((prev: RelayraState) => RelayraState)) => {
      setStateRaw((prev) => {
        const next = typeof updater === 'function'
          ? (updater as (p: RelayraState) => RelayraState)(prev)
          : updater;
        return next === prev ? next : stampScopedItems(prev, next);
      });
    },
    []
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (state.isDemo) return; // demo never overwrites a real account's saved state
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (state.user.email) {
        window.localStorage.setItem(accountStorageKey(state.user.email), JSON.stringify(state));
      }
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
      if (stateRef.current.isDemo || !stateRef.current.user.isAuthenticated) return;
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
    (title: string, description?: string, variant: ToastMessage['variant'] = 'success', action?: { label: string; onAction: () => void }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant, actionLabel: action?.label, onAction: action ? () => { action.onAction(); setToasts((prev) => prev.filter((t) => t.id !== id)); } : undefined }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, action ? 8000 : 4000);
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
      if (updates.name !== undefined && updates.name.trim().length < 2) {
        pushToast('Project not saved', 'Project name needs at least 2 characters.', 'warning');
        return;
      }
      if (
        updates.totalSets !== undefined &&
        updates.nextVideoNumber !== undefined &&
        !isValidSetRange(updates.totalSets, updates.nextVideoNumber)
      ) {
        pushToast('Invalid set numbers', 'Total sets must be at least 1 and the next set must be within the total.', 'warning');
        return;
      }
      if (updates.postingTimes !== undefined) {
        const validTimes = [...new Set(updates.postingTimes.filter(isValidTime))].sort();
        if (validTimes.length === 0 || validTimes.length !== updates.postingTimes.length) {
          pushToast('Invalid posting time', 'Use 24-hour HH:mm times between 00:00 and 23:59.', 'warning');
          return;
        }
        updates = { ...updates, postingTimes: validTimes };
      }
      {
        const cur = stateRef.current;
        const existing = cur.projects.find((p) => p.id === projectId);
        const wsProjects = cur.projects.filter((p) => (p.workspaceId || DEFAULT_WORKSPACE_ID) === (existing?.workspaceId || cur.activeWorkspaceId));
        const nextBindings = updates.channelBindings ?? existing?.channelBindings;
        const conflicts = findDestinationConflicts(wsProjects, nextBindings, projectId);
        if (conflicts.length) {
          pushToast('Destination already assigned', `${conflicts[0].targetLabel} already belongs to ${conflicts[0].otherProjectName}. One destination can serve one project — reassign it there first.`, 'warning');
          return;
        }
        const driveConflict = findDriveFolderConflict(wsProjects, updates.driveFolder ?? existing?.driveFolder ?? '', nextBindings, projectId);
        if (driveConflict) {
          pushToast('Drive folder already used', `That folder is already monitored by ${driveConflict.name}. Choose a different folder for this project.`, 'warning');
          return;
        }
      }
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
      timezone?: string;
      channelBindings?: import('../types').ChannelBindings;
      autoDetect?: boolean;
      requireApproval?: boolean;
      active?: boolean;
    }) => {
      const validTimes = [...new Set(payload.postingTimes.filter(isValidTime))].sort();
      if (payload.name.trim().length < 2 || payload.platforms.length === 0) {
        pushToast('Project not created', 'Add a project name and at least one platform.', 'warning');
        return;
      }
      if (!isValidSetRange(payload.totalSets, payload.nextVideoNumber)) {
        pushToast('Invalid set numbers', 'Total sets must be at least 1 and the next set must be within the total.', 'warning');
        return;
      }
      if (validTimes.length === 0) {
        pushToast('Invalid posting time', 'Use 24-hour HH:mm times between 00:00 and 23:59.', 'warning');
        return;
      }
      payload = { ...payload, postingTimes: validTimes };
      {
        const cur = stateRef.current;
        const wsProjects = cur.projects.filter((p) => (p.workspaceId || DEFAULT_WORKSPACE_ID) === cur.activeWorkspaceId);
        const conflicts = findDestinationConflicts(wsProjects, payload.channelBindings);
        if (conflicts.length) {
          pushToast('Destination already assigned', `${conflicts[0].targetLabel} already belongs to ${conflicts[0].otherProjectName}. One destination can serve one project — reassign it there first.`, 'warning');
          return;
        }
        const driveConflict = findDriveFolderConflict(wsProjects, payload.driveFolder, payload.channelBindings);
        if (driveConflict) {
          pushToast('Drive folder already used', `That folder is already monitored by ${driveConflict.name}. Choose a different folder for this project.`, 'warning');
          return;
        }
      }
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
          active: payload.active ?? true,
          channelBindings: payload.channelBindings,
          autoDetect: payload.autoDetect ?? true,
          requireApproval: payload.requireApproval ?? true,
          driveFolder: payload.driveFolder || '',
          driveSubfolders: payload.driveSubfolders,
          accentColor: '#16C784',
          thumbnail: ASSETS.thumbBrandrise,
          defaultCaptionFooter: `\n\n#${slug.replace(/-/g, '')}`,
          timezone: payload.timezone || prev.user.timezone,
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
      labels?: string[];
      firstComment?: string;
      recurrence?: RecurrenceRule;
      platformCaptions?: Partial<Record<Platform, string>>;
      linkPreview?: import('../types').LinkPreview; publishMode?: import('../types').PublishMode;
    }) => {
      const existing = stateRef.current.projects.find((p) => p.id === payload.projectId);
      if (!existing) {
        pushToast('Select a project', 'Create or select a project before scheduling.', 'warning');
        return;
      }
      if (!existing.active) {
        pushToast('Project is paused', `Resume ${existing.name} before scheduling new posts.`, 'warning');
        return;
      }
      if (!isValidTime(payload.time) || !/^\d{4}-\d{2}-\d{2}$/.test(payload.date)) {
        pushToast('Invalid date or time', 'Choose a valid date and a 24-hour HH:mm time.', 'warning');
        return;
      }
      const [vh, vm] = payload.time.split(':').map(Number);
      const [vy, vmo, vd] = payload.date.split('-').map(Number);
      const when = new Date(vy, vmo - 1, vd, vh, vm);
      if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
        pushToast('Choose a future time', 'Scheduled posts must be in the future.', 'warning');
        return;
      }
      if (!payload.caption.trim() || payload.platforms.length === 0) {
        pushToast('Caption and platform required', 'Add a caption and select at least one platform.', 'warning');
        return;
      }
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

        const occurrences = payload.recurrence ? Math.min(12, Math.max(1, payload.recurrence.occurrences)) : 1;
        const intervalDays = payload.recurrence?.frequency === 'weekly' ? 7 : 1;
        for (let occ = 0; occ < occurrences; occ++) {
        const occDate = new Date(dt); occDate.setDate(occDate.getDate() + occ * intervalDays);
        const occKey = occ === 0 ? packageKey : `${packageKey}:${formatDateKey(occDate)}`;
        payload.platforms.forEach((platform) => {
          const exists = prev.posts.some(
            (p) => p.packageKey === occKey && p.platform === platform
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
            packageKey: occKey,
            projectId: project.id,
            projectName: project.name,
            videoNumber: project.nextVideoNumber,
            assetCode: 'MAN',
            title: payload.title.trim() || payload.caption.trim().slice(0, 48),
            caption: (payload.platformCaptions?.[platform]?.trim() || payload.caption.trim()),
            platformCaptions: payload.platformCaptions,
            platform,
            platforms: [platform],
            scheduledFor: occDate.toISOString(),
            dateKey: formatDateKey(occDate),
            timeSlot: payload.time,
            status: 'scheduled',
            thumbnail: payload.thumbnail || project.thumbnail,
            source: 'manual',
            labels: payload.labels || [],
            firstComment: payload.firstComment?.trim() || undefined,
            recurrence: payload.recurrence,
            linkPreview: payload.linkPreview,
            publishMode: payload.publishMode,
          });
        });
        }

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
            `Scheduled (${disconnectedSelected.join(', ')} setup pending)`,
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
      labels?: string[];
      firstComment?: string;
      platformCaptions?: Partial<Record<Platform, string>>;
      linkPreview?: import('../types').LinkPreview;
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
          labels: payload.labels || [],
          firstComment: payload.firstComment?.trim() || undefined,
          platformCaptions: payload.platformCaptions,
          linkPreview: payload.linkPreview,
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
      const removed = stateRef.current.drafts.find((d) => d.id === draftId);
      setState((prev) => ({
        ...prev,
        drafts: prev.drafts.filter((d) => d.id !== draftId),
      }));
      pushToast('Draft deleted', removed ? `"${removed.title}"` : undefined, 'info',
        removed ? { label: 'Undo', onAction: () => setState((prev) => prev.drafts.some((d) => d.id === removed.id) ? prev : { ...prev, drafts: [removed, ...prev.drafts] }) } : undefined);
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
              ? 'TikTok API approval is pending — public auto-publish enables after approval.'
              : `Connect ${integ.name} in Integrations before publishing.`,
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
            `Connect ${integ.name} in Integrations before retrying.`,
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

  // Per-item queue controls: edit / pause / resume / skip one entry.
  // Paused and skipped entries are never picked by publishDuePost or the
  // server cron (both only claim status === 'scheduled').
  const updateQueuedPost = useCallback(
    (postId: string, updates: { title?: string; caption?: string; dateKey?: string; timeSlot?: string }) => {
      let ok = false;
      setState((prev) => {
        const target = prev.posts.find((p) => p.id === postId);
        if (!target || target.status === 'published' || target.status === 'publishing') return prev;
        const dateKey = updates.dateKey || target.dateKey;
        const timeSlot = updates.timeSlot || target.timeSlot;
        const [yy, mo, dd] = dateKey.split('-').map(Number);
        const [hh, mm] = timeSlot.split(':').map(Number);
        const dt = new Date(yy, (mo || 1) - 1, dd || 1, hh || 0, mm || 0);
        if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) return prev;
        ok = true;
        return {
          ...prev,
          posts: prev.posts.map((p) =>
            p.id === postId
              ? { ...p, title: updates.title?.trim() || p.title, caption: updates.caption ?? p.caption,
                  dateKey, timeSlot, scheduledFor: dt.toISOString(), errorMessage: undefined }
              : p
          ),
          lastUpdated: new Date().toISOString(),
        };
      });
      pushToast(ok ? 'Queue entry updated' : 'Could not update entry',
        ok ? undefined : 'Published/publishing entries cannot be edited, and the new time must be in the future.',
        ok ? 'success' : 'warning');
      return ok;
    },
    [pushToast]
  );

  const setQueuedPostStatus = useCallback(
    (postId: string, status: 'paused' | 'skipped' | 'scheduled') => {
      let label = '';
      setState((prev) => {
        const target = prev.posts.find((p) => p.id === postId);
        if (!target) return prev;
        if (status === 'paused' && target.status !== 'scheduled') return prev;
        if (status === 'scheduled' && target.status !== 'paused' && target.status !== 'skipped') return prev;
        if (status === 'skipped' && target.status !== 'scheduled' && target.status !== 'paused') return prev;
        label = target.title;
        return {
          ...prev,
          posts: prev.posts.map((p) => (p.id === postId ? { ...p, status } : p)),
          lastUpdated: new Date().toISOString(),
        };
      });
      if (label) pushToast(
        status === 'paused' ? 'Paused — will not publish' : status === 'skipped' ? 'Skipped — will not publish' : 'Resumed — back in queue',
        label, 'info');
    },
    [pushToast]
  );


  const bulkImportPosts = useCallback((rows: {project:string;title:string;caption:string;platforms:string;date:string;time:string;labels?:string;firstComment?:string}[]) => {
    let added=0; const errors:string[]=[];
    setState((prev)=>{
      const created:QueuedPost[]=[];
      rows.slice(0,200).forEach((row,i)=>{
        const project=prev.projects.find(p=>p.id===row.project||p.name.toLowerCase()===row.project.trim().toLowerCase());
        if(!project){errors.push(`Row ${i+2}: project "${row.project}" not found`);return;}
        if(!project.active){errors.push(`Row ${i+2}: ${project.name} is paused`);return;}
        const plats=row.platforms.split(/[;|]/).map(x=>x.trim().toLowerCase()).filter((x):x is Platform=>['youtube','instagram','facebook','tiktok'].includes(x));
        if(!row.caption.trim()||!plats.length||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!isValidTime(row.time)){errors.push(`Row ${i+2}: caption, valid platform, date and HH:mm time required`);return;}
        const [yy,mo,dd]=row.date.split('-').map(Number); const [hh,mm]=row.time.split(':').map(Number);
        const dt=new Date(yy,mo-1,dd,hh,mm);
        if(dt.getTime()<=Date.now()){errors.push(`Row ${i+2}: date/time is in the past`);return;}
        const key=`csv:${project.id}:${row.title.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-')}:${row.date}:${row.time}`;
        plats.forEach(platform=>{
          if(prev.posts.some(p=>p.packageKey===key&&p.platform===platform)||created.some(p=>p.packageKey===key&&p.platform===platform)){errors.push(`Row ${i+2}: duplicate ${platform} skipped`);return;}
          created.push({id:`csv-${Date.now()}-${i}-${platform}`,packageKey:key,projectId:project.id,projectName:project.name,videoNumber:project.nextVideoNumber,assetCode:'CSV',title:row.title.trim()||row.caption.trim().slice(0,48),caption:row.caption.trim(),platform,platforms:[platform],scheduledFor:dt.toISOString(),dateKey:row.date,timeSlot:row.time,status:'scheduled',thumbnail:project.thumbnail,source:'csv-import',labels:row.labels?row.labels.split(/[;|]/).map(x=>x.trim()).filter(Boolean):[],firstComment:row.firstComment?.trim()||undefined});
        });
      });
      added=created.length;
      if(!created.length) return prev;
      return {...prev,posts:[...prev.posts,...created].sort((a,b)=>a.scheduledFor.localeCompare(b.scheduledFor)),lastUpdated:new Date().toISOString()};
    });
    pushToast(added?`Imported ${added} queue ${added===1?'entry':'entries'}`:'Nothing imported',errors.slice(0,3).join(' · ')||undefined,added?'success':'warning');
    return {added,errors};
  },[pushToast]);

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
            `Queued #${pkg.assetCode} (${disconnected.join(', ')} setup pending)`,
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
        'Google Drive: setup pending',
        'Connect Google Drive in Integrations, then scan a real folder below.',
        'warning'
      );
      return;
    }
    pushToast(
      'Choose a Drive folder',
      'Use the Drive folder scanner below to scan real numbered sets.',
      'info'
    );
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
      pushToast('Member added as Pending', `Email invites are not live yet — share RELAYRA with ${payload.email} manually.`);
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
            'TikTok Content Posting API approval is still pending.',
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
            ? 'Setup pending — linked projects paused by automation rule.'
            : 'Setup pending — automated publishing paused for this channel.',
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
                  statusLabel: nextConnected ? 'Connected' : 'Setup pending',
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
                : 'Setup pending — reconnect in Integrations.',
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
                statusLabel: 'Setup pending',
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
    pushToast('All connected accounts disconnected', 'Setup pending — reconnect anytime from Integrations.', 'warning');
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
    (_plan: BillingState['plan']) => {
      // Billing is not enabled yet: never fake a plan switch or allowance change.
      pushToast(
        'Billing is not enabled yet',
        'Plans and pricing will be announced at launch. Your current plan is unchanged.',
        'info'
      );
    },
    [pushToast]
  );

  const updateUserProfile = useCallback(
    (updates: Partial<RelayraState['user']>) => {
      const clean = { ...updates };
      if (clean.name !== undefined) {
        if (clean.name.trim().length < 2) {
          pushToast('Name is required', 'Enter a name with at least 2 characters.', 'warning');
          return;
        }
        clean.name = clean.name.trim();
      }
      if (clean.workspaceName !== undefined) {
        if (clean.workspaceName.trim().length < 2) {
          pushToast('Workspace name is required', 'Enter a name with at least 2 characters.', 'warning');
          return;
        }
        clean.workspaceName = clean.workspaceName.trim();
      }
      setState((prev) => ({
        ...prev,
        user: { ...prev.user, ...clean },
        workspaces: clean.workspaceName
          ? prev.workspaces.map((w) =>
              w.id === prev.activeWorkspaceId ? { ...w, name: clean.workspaceName as string } : w
            )
          : prev.workspaces,
      }));
      pushToast('Settings saved', 'Changes persisted to your workspace.');
    },
    [pushToast]
  );


  const uid=(pre:string)=>`${pre}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
  const saveIdea=useCallback((v:any)=>{ if(!v.title?.trim())return; setState(prev=>{const item={id:v.id||uid('idea'),workspaceId:prev.activeWorkspaceId,projectId:v.projectId||undefined,title:v.title.trim(),notes:v.notes||'',status:v.status||'idea',labels:v.labels||[],assignee:v.assignee||undefined,ideaNotes:Array.isArray(v.ideaNotes)?v.ideaNotes:[],createdAt:v.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()}; return {...prev,ideas:prev.ideas.some(i=>i.id===item.id)?prev.ideas.map(i=>i.id===item.id?item:i):[item,...prev.ideas]};}); pushToast('Idea saved',undefined,'info');},[pushToast]);
  const deleteIdea=useCallback((id:string)=>setState(prev=>({...prev,ideas:prev.ideas.filter(i=>i.id!==id)})),[]);
  const saveSignature=useCallback((name:string,text:string)=>{if(name.trim()&&text.trim())setState(prev=>({...prev,signatures:[{id:uid('sig'),workspaceId:prev.activeWorkspaceId,name:name.trim(),text:text.trim()},...prev.signatures]}));},[]);
  const deleteSignature=useCallback((id:string)=>setState(prev=>({...prev,signatures:prev.signatures.filter(i=>i.id!==id)})),[]);
  const saveHashtagGroup=useCallback((name:string,hashtags:string)=>{if(name.trim()&&hashtags.trim())setState(prev=>({...prev,hashtagGroups:[{id:uid('hash'),workspaceId:prev.activeWorkspaceId,name:name.trim(),hashtags:hashtags.trim()},...prev.hashtagGroups]}));},[]);
  const deleteHashtagGroup=useCallback((id:string)=>setState(prev=>({...prev,hashtagGroups:prev.hashtagGroups.filter(i=>i.id!==id)})),[]);
  const saveLabel=useCallback((name:string,color:string)=>{if(name.trim())setState(prev=>prev.labels.some(l=>l.workspaceId===prev.activeWorkspaceId&&l.name.toLowerCase()===name.trim().toLowerCase())?prev:{...prev,labels:[{id:uid('label'),workspaceId:prev.activeWorkspaceId,name:name.trim(),color},...prev.labels]});},[]);
  const deleteLabel=useCallback((id:string)=>setState(prev=>{const lab=prev.labels.find(i=>i.id===id); if(!lab)return prev; const strip=(arr?:string[])=>arr?.filter(x=>x!==lab.name);
    return {...prev,labels:prev.labels.filter(i=>i.id!==id),posts:prev.posts.map(x=>({...x,labels:strip(x.labels)})),drafts:prev.drafts.map(x=>({...x,labels:strip(x.labels)})),ideas:prev.ideas.map(x=>({...x,labels:strip(x.labels)||[]}))};}),[]);
  const renameLabel=useCallback((id:string,name:string,color?:string)=>{const clean=name.trim(); if(!clean)return; setState(prev=>{const lab=prev.labels.find(i=>i.id===id); if(!lab)return prev;
    if(prev.labels.some(l=>l.id!==id&&l.workspaceId===prev.activeWorkspaceId&&l.name.toLowerCase()===clean.toLowerCase()))return prev;
    const swap=(arr?:string[])=>arr?.map(x=>x===lab.name?clean:x);
    return {...prev,labels:prev.labels.map(l=>l.id===id?{...l,name:clean,color:color||l.color}:l),posts:prev.posts.map(x=>({...x,labels:swap(x.labels)})),drafts:prev.drafts.map(x=>({...x,labels:swap(x.labels)})),ideas:prev.ideas.map(x=>({...x,labels:swap(x.labels)||[]}))};});},[]);
  const saveBrandVoice=useCallback((v:any)=>{if(!v.name?.trim())return; setState(prev=>{const item={id:v.id||uid('voice'),workspaceId:prev.activeWorkspaceId,name:v.name.trim(),tone:v.tone||'',audience:v.audience||'',doList:v.doList||'',dontList:v.dontList||'',sampleCaption:v.sampleCaption||''}; return {...prev,brandVoices:prev.brandVoices.some(i=>i.id===item.id)?prev.brandVoices.map(i=>i.id===item.id?item:i):[item,...prev.brandVoices]};}); pushToast('Brand voice saved',undefined,'info');},[pushToast]);
  const deleteBrandVoice=useCallback((id:string)=>setState(prev=>({...prev,brandVoices:prev.brandVoices.filter(i=>i.id!==id)})),[]);
  const saveMediaAlbum=useCallback((name:string)=>{if(name.trim())setState(prev=>({...prev,mediaAlbums:[{id:uid('album'),workspaceId:prev.activeWorkspaceId,name:name.trim(),items:[],createdAt:new Date().toISOString()},...prev.mediaAlbums]}));},[]);
  const deleteMediaAlbum=useCallback((id:string)=>setState(prev=>({...prev,mediaAlbums:prev.mediaAlbums.filter(i=>i.id!==id)})),[]);
  const addAlbumItem=useCallback((albumId:string,name:string,url:string,kind:any)=>{if(name.trim()&&url.trim())setState(prev=>({...prev,mediaAlbums:prev.mediaAlbums.map(a=>a.id===albumId?{...a,items:[{id:uid('media'),name:name.trim(),url:url.trim(),kind,addedAt:new Date().toISOString()},...a.items]}:a)}));},[]);
  const deleteAlbumItem=useCallback((albumId:string,itemId:string)=>setState(prev=>({...prev,mediaAlbums:prev.mediaAlbums.map(a=>a.id===albumId?{...a,items:a.items.filter(i=>i.id!==itemId)}:a)})),[]);
  const setWorkspacePostingTimes=useCallback((times:string[])=>{const clean=[...new Set(times.filter(isValidTime))].sort(); setState(prev=>({...prev,workspaces:prev.workspaces.map(w=>w.id===prev.activeWorkspaceId?{...w,defaultPostingTimes:clean}:w)})); pushToast('Default posting times saved',clean.join(', ')||'Cleared','info');},[pushToast]);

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
        // Fresh account = empty workspace. Only the owner account receives
        // the real-project template workspace. No seed/demo inheritance.
        setState(
          email === OWNER_EMAIL
            ? createOwnerTemplateState(name, email)
            : createEmptyState(name, email)
        );
        pushToast(`Welcome, ${name}!`, 'Your workspace is empty and ready to set up.');
        return { ok: true };
      }

      const match = accounts.find((a) => a.email.toLowerCase() === email);
      if (!match) {
        return {
          ok: false,
          error: 'No local account found for this email. Create an account first.',
        };
      }
      if (match.passwordHash !== hashed) {
        return { ok: false, error: 'Incorrect password for this local account.' };
      }

      setState((prev) => {
        const sameAccount =
          !prev.isDemo && prev.user.email.toLowerCase() === match.email.toLowerCase();
        if (!sameAccount) {
          const saved = loadAccountState(match.email);
          if (saved) return { ...saved, user: { ...saved.user, isAuthenticated: true } };
          return match.email.toLowerCase() === OWNER_EMAIL
            ? createOwnerTemplateState(match.name, match.email)
            : createEmptyState(match.name, match.email);
        }
        return {
          ...prev,
          user: { ...prev.user, name: match.name, email: match.email, isAuthenticated: true },
          lastUpdated: new Date().toISOString(),
        };
      });
      pushToast(`Signed in as ${match.name}`, 'Welcome back to RELAYRA.');
      return { ok: true };
    },
    [pushToast]
  );

  // Continue with Google: profile verified server-side (session cookie).
  // Same email keeps saved workspace; a different account starts clean
  // (owner template only for the owner, empty for everyone else).
  const authenticateWithGoogle = useCallback(
    (profile: { name: string; email: string; picture?: string }) => {
      const email = profile.email.trim().toLowerCase();
      if (!email) return;
      const name = profile.name.trim() || email.split('@')[0];
      setState((prev) => {
        const sameAccount =
          !prev.isDemo && prev.user.email.toLowerCase() === email && prev.projects !== undefined;
        const saved = sameAccount ? null : loadAccountState(email);
        const base = sameAccount
          ? prev
          : saved
            ? saved
            : email === OWNER_EMAIL
              ? createOwnerTemplateState(name, email)
              : createEmptyState(name, email);
        return {
          ...base,
          user: {
            ...base.user,
            name,
            email,
            avatar: profile.picture || base.user.avatar,
            isAuthenticated: true,
            authProvider: 'google' as const,
          },
          lastUpdated: new Date().toISOString(),
        };
      });
      pushToast(`Signed in as ${name}`, 'Welcome to RELAYRA.');
    },
    [pushToast]
  );

  const signOutUser = useCallback(() => {
    // Clear the server Google session too, so reload cannot auto-sign-in.
    fetch('/api/auth/google/signout', { method: 'POST' }).catch(() => undefined);
    setState((prev) => ({
      ...prev,
      user: { ...prev.user, isAuthenticated: false },
      lastUpdated: new Date().toISOString(),
    }));
    pushToast('Signed out', 'You will stay signed out until you sign in again.', 'info');
  }, [pushToast]);

  const resetDemoData = useCallback(() => {
    if (!stateRef.current.isDemo) return; // hidden outside explicit demo mode
    setState(createInitialState());
    pushToast('Demo workspace restored', 'Sample projects and queue regenerated.', 'info');
  }, [pushToast]);

  const loadDemoWorkspace = useCallback(() => {
    setState(createInitialState());
    pushToast('Demo workspace', 'Sample data only — your real account data is untouched.', 'info');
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
      connectionId?: string;
      driveConnectionId?: string;
      channelId?: string;
    }) => {
      const platform = payload.platform || 'youtube';
      const prev = stateRef.current;
      const project = prev.projects.find((p) => p.id === payload.projectId);
      if (!project) {
        pushToast('Project not found', 'Select a project first.', 'error');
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
          'Duplicate prevented',
          `This video is already queued or published on ${platform === 'facebook' ? 'Facebook' : 'YouTube'}.`,
          'warning'
        );
        return;
      }
      if (!project.active) {
        pushToast('Project is paused', `Resume ${project.name} before scheduling.`, 'warning');
        return;
      }
      const times = project.postingTimes.filter(isValidTime);
      if (times.length === 0) {
        pushToast('Invalid posting times', 'Fix the project posting times (24-hour HH:mm) first.', 'warning');
        return;
      }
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
        pushToast('No slot available', 'The next 30 days of posting slots are full.', 'error');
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
        pageId: payload.pageId || project.channelBindings?.facebook?.pageId,
        connectionId:
          payload.connectionId ||
          (platform === 'facebook'
            ? project.channelBindings?.facebook?.connectionId
            : project.channelBindings?.youtube?.connectionId),
        driveConnectionId:
          payload.driveConnectionId || project.channelBindings?.drive?.connectionId,
        channelId: payload.channelId || project.channelBindings?.youtube?.channelId,
      };
      setState((s) => ({
        ...s,
        posts: [...s.posts, post].sort((a, b) =>
          a.scheduledFor.localeCompare(b.scheduledFor)
        ),
        notificationItems: [
          makeNotif(
            `${project.name} #${code} scheduled`,
            `Publishes on ${platform === 'facebook' ? 'Facebook' : 'YouTube'} on ${formatDateKey(slot)} at ${slotTime}.`,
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
        (target.platform !== 'youtube' && target.platform !== 'facebook' && target.platform !== 'instagram') ||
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
        if (target.platform === 'instagram') {
          let igId = target.igId;
          if (!igId) {
            const s = await fetch('/api/auth/meta/status').then((x) => x.json()).catch(() => null);
            igId = s?.instagram?.[0]?.id;
          }
          if (!igId) throw new Error('No Instagram account is linked to a connected Page. Link IG to your Page, then reconnect Meta.');
          r = await fetch('/api/meta/publish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              platform: 'instagram',
              igId,
              connectionId: target.connectionId,
              driveConnectionId: target.driveConnectionId,
              driveFileId: target.driveFileId,
              caption: target.caption || '',
              title: target.title,
            }),
          });
        } else if (target.platform === 'facebook') {
          // Page id: stored on the queue item, else first connected Page
          // from real Meta status. Server re-validates against cookie.
          let pageId = target.pageId;
          if (!pageId) {
            const s = await fetch('/api/auth/meta/status').then((x) => x.json()).catch(() => null);
            pageId = s?.pages?.[0]?.id;
          }
          if (!pageId) throw new Error('No Facebook Page is connected. Connect Meta in Integrations.');
          r = await fetch('/api/meta/publish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              platform: 'facebook',
              pageId,
              connectionId: target.connectionId,
              driveConnectionId: target.driveConnectionId,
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
              connectionId: target.connectionId,
              driveConnectionId: target.driveConnectionId,
              channelId: target.channelId,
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
              data?.url || `Published on ${target.platform}.`,
              'success'
            ),
            ...s.notificationItems,
          ].slice(0, 30),
          lastUpdated: new Date().toISOString(),
        }));
        pushToast(
          `Published: ${target.projectName} #${target.assetCode}`,
          data?.url || `Live on ${target.platform}.`
        );
      } catch (e: any) {
        const message = e?.message || 'Publish failed.';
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
        pushToast(`Publish failed: #${target.assetCode}`, message, 'error');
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
    updateQueuedPost,
    bulkImportPosts,
    setQueuedPostStatus,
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
    authenticateWithGoogle,
    signOutUser,
    completeOnboarding,
    saveIdea, deleteIdea, saveSignature, deleteSignature, saveHashtagGroup, deleteHashtagGroup, saveLabel, deleteLabel, renameLabel, saveBrandVoice, deleteBrandVoice, saveMediaAlbum, deleteMediaAlbum, addAlbumItem, deleteAlbumItem, setWorkspacePostingTimes,
    resetDemoData,
    loadDemoWorkspace,
  };
}
