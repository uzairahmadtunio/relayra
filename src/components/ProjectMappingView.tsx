import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight, FolderOpen, Link2 } from 'lucide-react';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import { SwitchToggle } from './UiPrimitives';
import type { ChannelBindings, ConnectionProvider, Platform, Project } from '../types';
import { connectUrl, connectionDisplayName, useConnections } from './connections';
import { findDestinationConflicts, findDriveFolderConflict } from './projectGuards';

// Project Account Mapping (redesign board 2026-12-30): each project picks the
// exact YouTube channel / Instagram / Facebook Page / TikTok account /
// Google Drive account it uses, from the real connected accounts only.
// Nothing is saved until "Save Changes"; one destination can serve one
// project (projectGuards), enforced inline and again before save.

type RowKey = Platform | 'drive';

interface Draft {
  bindings: ChannelBindings;
  platforms: Platform[];
  driveEnabled: boolean;
}

interface DestOption {
  value: string; // `${connectionId}|${targetId}`
  label: string;
}

function cloneBindings(b?: ChannelBindings): ChannelBindings {
  return b ? (JSON.parse(JSON.stringify(b)) as ChannelBindings) : {};
}

function initialDraft(project: Project): Draft {
  const bindings = cloneBindings(project.channelBindings);
  return {
    bindings,
    platforms: [...project.platforms],
    // Drive toggle = a Drive binding (or a monitored folder) is present.
    driveEnabled: Boolean(bindings.drive),
  };
}

function ProjectThumb({ project }: { project: Project }) {
  const [failed, setFailed] = useState(false);
  if (project.thumbnail && !failed) {
    return (
      <img
        src={project.thumbnail}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-200"
      />
    );
  }
  const initials = project.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';
  return (
    <span
      aria-hidden="true"
      className="w-10 h-10 rounded-lg shrink-0 flex items-center justify-center text-xs font-bold text-white"
      style={{ backgroundColor: project.accentColor || '#101828' }}
    >
      {initials}
    </span>
  );
}

export function ProjectMappingView({
  projects,
  workspaceId,
  onUpdateProject,
  onPushToast,
}: {
  projects: Project[];
  workspaceId?: string;
  onUpdateProject: (id: string, updates: Partial<Project>) => void;
  onPushToast: (
    title: string,
    desc?: string,
    variant?: 'success' | 'info' | 'warning' | 'error'
  ) => void;
}) {
  const conns = useConnections();
  const [selectedId, setSelectedId] = useState<string | null>(projects[0]?.id ?? null);
  const selected = projects.find((p) => p.id === selectedId) ?? projects[0] ?? null;

  const [draft, setDraft] = useState<Draft | null>(() =>
    projects[0] ? initialDraft(projects[0]) : null
  );
  const [baseline, setBaseline] = useState<Draft | null>(draft);
  const [draftForId, setDraftForId] = useState<string | null>(projects[0]?.id ?? null);
  const [saveError, setSaveError] = useState('');

  // Switching projects loads that project's saved mapping as a fresh draft.
  useEffect(() => {
    if (selected && draftForId !== selected.id) {
      const fresh = initialDraft(selected);
      setDraft(fresh);
      setBaseline(fresh);
      setDraftForId(selected.id);
      setSaveError('');
    }
  }, [selected, draftForId]);

  const dirty = Boolean(
    draft && baseline && JSON.stringify(draft) !== JSON.stringify(baseline)
  );

  // A platform with no connected destination can never be ON: seed/legacy
  // projects may list Instagram/TikTok in `platforms` while no account is
  // connected, which previously rendered an ON toggle next to a disabled
  // "No account connected" select. Force those rows off (and disabled)
  // once connections have loaded, in both draft and baseline so the
  // initial view shows no phantom unsaved changes.
  const destinationCounts: Record<RowKey, number> = {
    youtube: conns.google.reduce((n, c) => n + (c.channels?.length || 0), 0),
    instagram: conns.meta.reduce((n, c) => n + (c.instagram?.length || 0), 0),
    facebook: conns.meta.reduce((n, c) => n + (c.pages?.length || 0), 0),
    tiktok: conns.tiktok.length,
    drive: conns.google.length,
  };
  const { youtube: ytCount, instagram: igCount, facebook: fbCount, tiktok: ttCount, drive: driveCount } =
    destinationCounts;
  useEffect(() => {
    if (conns.loading || !draft) return;
    const counts: Record<RowKey, number> = {
      youtube: ytCount,
      instagram: igCount,
      facebook: fbCount,
      tiktok: ttCount,
      drive: driveCount,
    };
    const clean = (d: Draft): Draft => ({
      ...d,
      platforms: d.platforms.filter((p) => counts[p] > 0),
      driveEnabled: counts.drive > 0 ? d.driveEnabled : false,
    });
    const cleanedDraft = clean(draft);
    if (JSON.stringify(cleanedDraft) !== JSON.stringify(draft)) setDraft(cleanedDraft);
    if (baseline) {
      const cleanedBaseline = clean(baseline);
      if (JSON.stringify(cleanedBaseline) !== JSON.stringify(baseline)) {
        setBaseline(cleanedBaseline);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conns.loading, ytCount, igCount, fbCount, ttCount, driveCount, draftForId]);

  // Bindings as they would be saved: Drive toggle off clears the Drive
  // binding; a platform toggle off keeps its binding but drops the platform.
  const savedBindings: ChannelBindings = useMemo(() => {
    if (!draft) return {};
    return draft.driveEnabled ? draft.bindings : { ...draft.bindings, drive: undefined };
  }, [draft]);

  const driveConnectionPresent = Boolean(
    draft?.bindings.drive &&
      conns.google.some((c) => c.id === draft.bindings.drive!.connectionId)
  );
  const driveFolderOut = !draft
    ? ''
    : draft.driveEnabled && draft.bindings.drive
      ? draft.bindings.drive.folderName || draft.bindings.drive.folderId || selected?.driveFolder || ''
      : selected?.driveFolder || '';

  const conflicts = useMemo(
    () => (selected ? findDestinationConflicts(projects, savedBindings, selected.id) : []),
    [projects, savedBindings, selected]
  );
  const driveConflict = useMemo(
    () =>
      selected && draft?.driveEnabled && (driveFolderOut || savedBindings.drive?.folderId)
        ? findDriveFolderConflict(projects, driveFolderOut, savedBindings, selected.id)
        : null,
    [projects, driveFolderOut, savedBindings, selected, draft]
  );

  if (!selected || !draft) {
    return (
      <div className="space-y-6 min-w-0">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1128]">
            Project Account Mapping
          </h1>
          <p className="text-sm text-[#64748B] mt-1">Assign the right accounts to each project.</p>
        </div>
        <div className="card-surface p-8 text-center space-y-2">
          <FolderOpen className="w-8 h-8 mx-auto text-[#94A3B8]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#101828]">No projects yet</p>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto leading-relaxed">
            Create a project first, then come back here to assign its exact YouTube channel,
            Instagram, Facebook Page, TikTok account and Google Drive source.
          </p>
        </div>
      </div>
    );
  }

  const selectProject = (id: string) => {
    setSelectedId(id);
    setSaveError('');
  };

  const setBinding = (key: RowKey, binding: ChannelBindings[RowKey] | undefined) => {
    setSaveError('');
    setDraft((d) => {
      if (!d) return d;
      const bindings = { ...d.bindings, [key]: binding };
      if (key === 'drive') {
        return { ...d, bindings, driveEnabled: Boolean(binding) };
      }
      // Picking a destination turns that platform on for the project.
      const platforms =
        binding && !d.platforms.includes(key) ? [...d.platforms, key] : d.platforms;
      return { ...d, bindings, platforms };
    });
  };

  const toggleRow = (key: RowKey) => {
    // No connected destination => forced off; never toggle on.
    if (!conns.loading && destinationCounts[key] === 0) return;
    setSaveError('');
    setDraft((d) => {
      if (!d) return d;
      if (key === 'drive') return { ...d, driveEnabled: !d.driveEnabled };
      return {
        ...d,
        platforms: d.platforms.includes(key)
          ? d.platforms.filter((p) => p !== key)
          : [...d.platforms, key],
      };
    });
  };

  // --- Real destinations from the connected accounts ---------------------
  const youtubeOptions: DestOption[] = conns.google.flatMap((c) =>
    (c.channels || []).map((ch) => ({
      value: `${c.id}|${ch.id}`,
      label: `${ch.title} — ${connectionDisplayName(c)}`,
    }))
  );
  const instagramOptions: DestOption[] = conns.meta.flatMap((c) =>
    (c.instagram || []).map((ig) => ({
      value: `${c.id}|${ig.id}`,
      label: `@${ig.username || ig.pageName} — ${connectionDisplayName(c)}`,
    }))
  );
  const facebookOptions: DestOption[] = conns.meta.flatMap((c) =>
    (c.pages || []).map((pg) => ({
      value: `${c.id}|${pg.id}`,
      label: `${pg.name} — ${connectionDisplayName(c)}`,
    }))
  );
  const tiktokOptions: DestOption[] = conns.tiktok.map((c) => ({
    value: `${c.id}|${c.accountId}`,
    label: connectionDisplayName(c),
  }));
  const driveOptions: DestOption[] = conns.google.map((c) => ({
    value: `${c.id}|${c.accountId}`,
    label: `Google Drive — ${connectionDisplayName(c)}${
      draft.bindings.drive?.connectionId === c.id && draft.bindings.drive.folderName
        ? ` / ${draft.bindings.drive.folderName}`
        : ''
    }`,
  }));

  const handleSelect = (key: RowKey, value: string) => {
    if (!value) {
      setBinding(key, undefined);
      return;
    }
    const sep = value.indexOf('|');
    const connectionId = value.slice(0, sep);
    const targetId = value.slice(sep + 1);
    if (key === 'youtube') {
      const ch = conns.google
        .find((c) => c.id === connectionId)
        ?.channels?.find((x) => x.id === targetId);
      setBinding('youtube', { connectionId, channelId: targetId, channelTitle: ch?.title || targetId });
    } else if (key === 'facebook') {
      const pg = conns.meta
        .find((c) => c.id === connectionId)
        ?.pages?.find((x) => x.id === targetId);
      setBinding('facebook', { connectionId, pageId: targetId, pageName: pg?.name || targetId });
    } else if (key === 'instagram') {
      const ig = conns.meta
        .find((c) => c.id === connectionId)
        ?.instagram?.find((x) => x.id === targetId);
      setBinding('instagram', {
        connectionId,
        igId: targetId,
        username: ig?.username || ig?.pageName || targetId,
      });
    } else if (key === 'tiktok') {
      const conn = conns.tiktok.find((c) => c.id === connectionId);
      setBinding('tiktok', {
        connectionId,
        openId: targetId,
        username: conn?.accountLabel || targetId,
      });
    } else {
      const conn = conns.google.find((c) => c.id === connectionId);
      if (!conn) return; // current assignment whose account is not connected — keep as-is
      const keepFolder = draft.bindings.drive?.connectionId === connectionId;
      setBinding('drive', {
        connectionId,
        accountLabel: conn?.accountLabel || connectionId,
        folderId: keepFolder ? draft.bindings.drive?.folderId || '' : '',
        folderName: keepFolder ? draft.bindings.drive?.folderName || '' : '',
      });
    }
  };

  const currentValue = (key: RowKey): string => {
    const b = draft.bindings;
    switch (key) {
      case 'youtube':
        return b.youtube ? `${b.youtube.connectionId}|${b.youtube.channelId}` : '';
      case 'facebook':
        return b.facebook ? `${b.facebook.connectionId}|${b.facebook.pageId}` : '';
      case 'instagram':
        return b.instagram ? `${b.instagram.connectionId}|${b.instagram.igId}` : '';
      case 'tiktok':
        return b.tiktok ? `${b.tiktok.connectionId}|${b.tiktok.openId}` : '';
      case 'drive':
        return b.drive
          ? `${b.drive.connectionId}|${
              conns.google.find((c) => c.id === b.drive!.connectionId)?.accountId || ''
            }`
          : '';
    }
  };

  const currentLabel = (key: RowKey): string => {
    const b = draft.bindings;
    switch (key) {
      case 'youtube':
        return b.youtube?.channelTitle || '';
      case 'facebook':
        return b.facebook?.pageName || '';
      case 'instagram':
        return b.instagram ? `@${b.instagram.username}` : '';
      case 'tiktok':
        return b.tiktok?.username || '';
      case 'drive':
        return b.drive
          ? `Google Drive — ${b.drive.accountLabel}${b.drive.folderName ? ` / ${b.drive.folderName}` : ''}`
          : '';
    }
  };

  const rows: {
    key: RowKey;
    name: string;
    countLabel: string;
    options: DestOption[];
    provider: ConnectionProvider;
    providerName: string;
    configured: boolean;
    emptyText: string;
  }[] = [
    {
      key: 'youtube',
      name: 'YouTube',
      countLabel: conns.loading
        ? 'Checking…'
        : `${youtubeOptions.length} ${youtubeOptions.length === 1 ? 'Channel' : 'Channels'} available`,
      options: youtubeOptions,
      provider: 'google',
      providerName: 'Google',
      configured: true,
      emptyText: conns.google.length
        ? 'No YouTube channel on the connected Gmail account(s)'
        : 'No Google account connected',
    },
    {
      key: 'instagram',
      name: 'Instagram',
      countLabel: conns.loading
        ? 'Checking…'
        : `${instagramOptions.length} ${instagramOptions.length === 1 ? 'Account' : 'Accounts'} available`,
      options: instagramOptions,
      provider: 'meta',
      providerName: 'Meta',
      configured: conns.metaConfigured,
      emptyText: conns.meta.length
        ? 'No Instagram account linked to the connected Pages'
        : 'No Meta account connected',
    },
    {
      key: 'facebook',
      name: 'Facebook',
      countLabel: conns.loading
        ? 'Checking…'
        : `${facebookOptions.length} ${facebookOptions.length === 1 ? 'Page' : 'Pages'} available`,
      options: facebookOptions,
      provider: 'meta',
      providerName: 'Meta',
      configured: conns.metaConfigured,
      emptyText: conns.meta.length
        ? 'No Facebook Page on the connected Meta account(s)'
        : 'No Meta account connected',
    },
    {
      key: 'tiktok',
      name: 'TikTok',
      countLabel: conns.loading
        ? 'Checking…'
        : `${tiktokOptions.length} ${tiktokOptions.length === 1 ? 'Account' : 'Accounts'} available`,
      options: tiktokOptions,
      provider: 'tiktok',
      providerName: 'TikTok',
      configured: conns.tiktokConfigured,
      emptyText: 'No TikTok account connected',
    },
    {
      key: 'drive',
      name: 'Google Drive',
      countLabel: conns.loading
        ? 'Checking…'
        : `${driveOptions.length} ${driveOptions.length === 1 ? 'Source' : 'Sources'} available`,
      options: driveOptions,
      provider: 'google',
      providerName: 'Google',
      configured: true,
      emptyText: 'No Google account connected',
    },
  ];

  const handleSave = () => {
    if (!dirty) return;
    if (draft.driveEnabled && (!draft.bindings.drive || !driveConnectionPresent)) {
      const msg = conns.google.length
        ? 'Select a connected Google Drive account for this project, or turn Google Drive off. A saved folder name alone is not a connection.'
        : 'No Google account is connected in this browser session. Connect Google first — a saved folder name alone is not a Drive connection.';
      setSaveError(msg);
      onPushToast('Mapping not saved', msg, 'warning');
      return;
    }
    if (conflicts.length) {
      const c = conflicts[0];
      const msg = `${c.targetLabel} already belongs to ${c.otherProjectName}. One destination can serve one project — pick another destination or reassign it there first.`;
      setSaveError(msg);
      onPushToast('Destination already assigned', msg, 'warning');
      return;
    }
    if (driveConflict) {
      const msg = `That Drive folder is already monitored by ${driveConflict.name}. Choose a different folder so content never mixes.`;
      setSaveError(msg);
      onPushToast('Drive folder already used', msg, 'warning');
      return;
    }
    // Persist the forced-off state too: platforms with no connected
    // destination (e.g. Instagram/TikTok with no account) are dropped.
    const platformsToSave = draft.platforms.filter((p) => destinationCounts[p] > 0);
    const draftToSave: Draft = {
      ...draft,
      platforms: platformsToSave,
      driveEnabled: destinationCounts.drive > 0 ? draft.driveEnabled : false,
    };
    onUpdateProject(selected.id, {
      channelBindings: savedBindings,
      platforms: platformsToSave,
      driveFolder: driveFolderOut,
    });
    setDraft(draftToSave);
    setBaseline(draftToSave);
    setSaveError('');
    onPushToast(
      'Project mapping saved',
      `${selected.name} now publishes to the accounts you assigned.`,
      'success'
    );
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1128]">
            Project Account Mapping
          </h1>
          <p className="text-sm text-[#64748B] mt-1">Assign the right accounts to each project.</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {dirty && <span className="text-xs font-medium text-amber-700">Unsaved changes</span>}
          <button
            type="button"
            onClick={handleSave}
            disabled={!dirty}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] disabled:opacity-40 disabled:cursor-not-allowed text-[#0A1128] text-sm font-semibold min-h-[44px] transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            Save Changes
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-5 items-start">
        {/* Project list: horizontal chips on phone, sidebar list on desktop */}
        <section aria-label="Projects" className="card-surface p-3 min-w-0">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B] px-2 pt-1 pb-2">
            Projects
          </h2>
          <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
            {projects.map((project) => {
              const isSelected = project.id === selected.id;
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => selectProject(project.id)}
                  aria-pressed={isSelected}
                  className={`flex items-center gap-3 p-2.5 rounded-xl border text-left min-w-[190px] lg:min-w-0 shrink-0 lg:shrink transition-colors min-h-[56px] ${
                    isSelected
                      ? 'border-[#16C784] bg-[#E8F9F2]'
                      : 'border-transparent hover:border-[#E6EBF1] hover:bg-[#F5F7FA]'
                  }`}
                >
                  <ProjectThumb project={project} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#101828] truncate">
                      {project.name}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                        project.active ? 'text-[#0F9D68]' : 'text-[#64748B]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full ${
                          project.active ? 'bg-[#16C784]' : 'bg-slate-300'
                        }`}
                      />
                      {project.active ? 'Active' : 'Paused'}
                    </span>
                  </span>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#0F9D68]' : 'text-[#94A3B8]'}`}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </section>

        {/* Assign Accounts */}
        <section aria-label="Assign Accounts" className="card-surface p-4 sm:p-6 min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#101828]">Assign Accounts</h2>
            <p className="text-xs text-[#64748B] truncate">
              for <span className="font-semibold text-[#101828]">{selected.name}</span>
            </p>
          </div>

          <div className="divide-y divide-[#E6EBF1]">
            {rows.map((row) => {
              const value = currentValue(row.key);
              const staleAssignment = Boolean(value) && !row.options.some((o) => o.value === value);
              // Keep a saved assignment visible even if its account is no
              // longer in the connected list, so it is never silently lost.
              const hasCurrent = staleAssignment;
              const noDestinations = !conns.loading && row.options.length === 0 && !hasCurrent;
              // Force OFF when there is no destination to publish to, even
              // if the saved project still lists the platform (initial
              // Instagram/TikTok ON bug).
              const enabled =
                !noDestinations &&
                (row.key === 'drive'
                  ? draft.driveEnabled && driveConnectionPresent
                  : draft.platforms.includes(row.key) && !staleAssignment);
              const options = hasCurrent
                ? [
                    {
                      value,
                      label: `${currentLabel(row.key)} — current assignment (account not connected)`,
                    },
                    ...row.options,
                  ]
                : row.options;
              const rowConflicts =
                row.key === 'drive'
                  ? []
                  : conflicts.filter((c) => c.platform === row.key);
              return (
                <div key={row.key} className="py-4 flex flex-wrap items-center gap-x-4 gap-y-3 min-w-0">
                  <div className="flex items-center gap-3 min-w-[150px]">
                    <span className="w-10 h-10 rounded-xl bg-[#F5F7FA] border border-[#E6EBF1] flex items-center justify-center shrink-0">
                      <PlatformIcon
                        platform={row.key === 'drive' ? 'google-drive' : row.key}
                        className={`w-5 h-5 ${
                          row.key === 'drive' ? '' : PLATFORM_META[row.key].iconColor
                        }`}
                      />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[#101828]">{row.name}</span>
                      <span className="block text-[11px] text-[#64748B] tabular-nums">
                        {row.countLabel}
                      </span>
                    </span>
                  </div>

                  <div className="order-3 sm:order-none basis-full sm:basis-0 flex-1 min-w-0">
                    <label className="sr-only" htmlFor={`mapping-${row.key}`}>
                      {row.name} destination for {selected.name}
                    </label>
                    <select
                      id={`mapping-${row.key}`}
                      value={value}
                      disabled={conns.loading || noDestinations}
                      onChange={(e) => handleSelect(row.key, e.target.value)}
                      className="w-full min-w-0 rounded-lg border border-[#E6EBF1] bg-white px-3 py-2.5 text-sm text-[#0A1128] min-h-[44px] disabled:bg-[#F5F7FA] disabled:text-[#64748B]"
                    >
                      <option value="">
                        {conns.loading
                          ? 'Loading connected accounts…'
                          : noDestinations
                            ? row.emptyText
                            : 'Not assigned'}
                      </option>
                      {options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    {noDestinations && (
                      <p className="mt-1.5 text-[11px] text-[#64748B] leading-relaxed">
                        {row.configured ? (
                          <>
                            Connect a {row.providerName} account in the Connections Center first,
                            then assign it here.{' '}
                            <button
                              type="button"
                              onClick={() => {
                                const u = connectUrl(row.provider, workspaceId);
                                if (u) window.location.href = u;
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-[#0F9D68] hover:underline min-h-[28px]"
                            >
                              <Link2 className="w-3 h-3" aria-hidden="true" />
                              Connect {row.providerName}
                            </button>
                          </>
                        ) : (
                          `${row.providerName} app setup is pending — connecting will unlock after configuration.`
                        )}
                      </p>
                    )}
                    {staleAssignment && (
                      <p className="mt-1.5 text-[11px] font-medium text-amber-800">
                        Saved assignment is not connected in this browser session — reconnect that account or choose another destination.
                      </p>
                    )}
                    {!noDestinations && enabled && !value && row.key !== 'drive' && (
                      <p className="mt-1.5 text-[11px] text-[#64748B]">
                        Enabled with no exact destination — the default connected account will be
                        used until you assign one.
                      </p>
                    )}
                    {row.key === 'drive' && !conns.loading && conns.google.length === 0 && (
                      <p className="mt-1.5 text-[11px] font-medium text-amber-800">
                        Not connected{selected.driveFolder ? ` — saved folder “${selected.driveFolder}” is only a project setting, not a Google Drive connection.` : '.'}
                      </p>
                    )}
                    {row.key === 'drive' && enabled && draft.bindings.drive && (
                      <p className="mt-1.5 text-[11px] text-[#64748B] break-words">
                        {draft.bindings.drive.folderName || draft.bindings.drive.folderId
                          ? `Folder: ${draft.bindings.drive.folderName || draft.bindings.drive.folderId}`
                          : selected.driveFolder
                            ? `Folder: ${selected.driveFolder}`
                            : 'No Drive folder set yet — set it in the project’s Drive settings.'}
                      </p>
                    )}
                    {rowConflicts.map((c) => (
                      <p
                        key={`${c.platform}-${c.targetLabel}-${c.otherProjectName}`}
                        role="alert"
                        className="mt-1.5 text-[11px] font-medium text-red-600 flex gap-1.5"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden="true" />
                        <span>
                          {c.targetLabel} is already used by {c.otherProjectName}. One destination
                          can serve one project.
                        </span>
                      </p>
                    ))}
                    {row.key === 'drive' && driveConflict && (
                      <p
                        role="alert"
                        className="mt-1.5 text-[11px] font-medium text-red-600 flex gap-1.5"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden="true" />
                        <span>
                          This Drive folder is already monitored by {driveConflict.name}. Choose a
                          different folder so content never mixes.
                        </span>
                      </p>
                    )}
                  </div>

                  <span className="ml-auto sm:ml-0 shrink-0">
                    <SwitchToggle
                      checked={enabled}
                      disabled={conns.loading || staleAssignment || noDestinations}
                      title={
                        noDestinations
                          ? `Connect a ${row.providerName} account first — ${row.name} cannot be enabled with no account`
                          : undefined
                      }
                      onChange={() => toggleRow(row.key)}
                      label={`${enabled ? 'Disable' : 'Enable'} ${row.name} for ${selected.name}`}
                    />
                  </span>
                </div>
              );
            })}
          </div>

          {saveError && (
            <p
              role="alert"
              className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-700 flex gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{saveError}</span>
            </p>
          )}

          <p className="mt-4 pt-4 border-t border-[#E6EBF1] text-[11px] text-[#64748B] leading-relaxed">
            Turning a platform off keeps its assigned destination for later; turning Google Drive
            off clears its Drive binding on save; the saved folder name stays as a project setting and does not mean Drive is connected. Changes apply only when you press Save
            Changes.
          </p>
        </section>
      </div>
    </div>
  );
}
