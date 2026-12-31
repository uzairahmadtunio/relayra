import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { AnalyticsView } from './components/AnalyticsView';
import { AuthScreen } from './components/AuthScreen';
import { AutomationView } from './components/AutomationView';
import { CalendarView } from './components/CalendarView';
import { ComposerView } from './components/ComposerView';
import { ContentLibraryView } from './components/ContentLibraryView';
import {
  ContentProjectsView,
  CreateProjectWizardModal,
} from './components/ContentProjectsView';
import { IdeasView } from './components/IdeasView';
import { DashboardView } from './components/DashboardView';
import { IntegrationsView } from './components/IntegrationsView';
import { ProjectMappingView } from './components/ProjectMappingView';
import { LandingPage } from './components/LandingPage';
import { OnboardingModal } from './components/OnboardingModal';
import { QueueView } from './components/QueueView';
import { SettingsBillingView } from './components/SettingsBillingView';
import { TeamView } from './components/TeamView';
import { ToastViewport, ViewSkeleton } from './components/UiPrimitives';
import { DEFAULT_WORKSPACE_ID } from './store/seedData';
import { useRelayraStore } from './store/useRelayraStore';
import type { AppView, SettingsTab } from './types';

const APP_VIEWS: AppView[] = ['landing','auth','dashboard','content','library','composer','calendar','queue','analytics','automation','team','integrations','mapping','ideas','settings'];
const SETTINGS_TABS: SettingsTab[] = ['profile','billing','notifications','workspace'];
function viewFromHash(): AppView | null {
  const seg = window.location.hash.replace(/^#\/?/, '').split('/')[0];
  return (APP_VIEWS as string[]).includes(seg) ? (seg as AppView) : null;
}

export default function App() {
  const {
    state,
    toasts,
    dismissToast,
    pushToast,
    toggleProjectActive,
    skipNextVideo,
    updateProject,
    createProject,
    deleteProject,
    createManualPost,
    saveDraft,
    deleteDraft,
    renameLabel,
    markPostPublished,
    retryPost,
    deletePost,
    updateQueuedPost,
    bulkImportPosts,
    setQueuedPostStatus,
    updateAutomation,
    toggleAutomationRule,
    approveInboxPackage,
    rejectInboxPackage,
    fixInboxPackage,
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
    saveIdea, deleteIdea, saveSignature, deleteSignature, saveHashtagGroup, deleteHashtagGroup, saveLabel, deleteLabel, saveBrandVoice, deleteBrandVoice, saveMediaAlbum, deleteMediaAlbum, addAlbumItem, deleteAlbumItem, setWorkspacePostingTimes,
    resetDemoData,
    loadDemoWorkspace,
    scheduleDriveSet,
    publishDuePost,
  } = useRelayraStore();

  const [settingsTab, setSettingsTab] = useState<SettingsTab>(() => {
    const tab = window.location.hash.split('/')[2];
    return SETTINGS_TABS.includes(tab as SettingsTab) ? (tab as SettingsTab) : 'workspace';
  });
  const [view, setViewState] = useState<AppView>(() => {
    const fromHash = viewFromHash();
    if (fromHash) return fromHash;
    return state.isDemo || state.user.isAuthenticated ? 'dashboard' : 'landing';
  });
  const setView = (next: AppView) => {
    setViewState(next);
    const target = `#/${next}`;
    if (window.location.hash !== target) window.history.pushState(null, '', target);
  };
  // Back/forward + pasted deep links drive the view; protected views still
  // bounce to auth via the sign-out guard below.
  useEffect(() => {
    const onHash = () => {
      const next = viewFromHash();
      if (next) {
        setViewState(next);
        const tab = window.location.hash.split('/')[2];
        if (next === 'settings' && tab && SETTINGS_TABS.includes(tab as SettingsTab)) {
          setSettingsTab(tab as SettingsTab);
        }
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deep-link target captured before any auth bounce, so sign-in returns
  // to e.g. #/queue instead of always landing on the dashboard.
  const pendingViewRef = useRef<AppView | null>(null);
  // Until the server-session check settles, a fresh load of a protected
  // deep link must not bounce to auth: local state may say signed-out
  // while the Google session cookie is still being restored.
  const [sessionCheckDone, setSessionCheckDone] = useState(false);

  // Continue with Google return / persistent session: verify the server
  // session cookie once on load. Sign-out clears it server-side, so this
  // never resurrects a signed-out session.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const auth = params.get('auth');
    if (auth) {
      params.delete('auth');
      const qs = params.toString();
      // Preserve the hash: dropping it here lost deep links on reload.
      window.history.replaceState(null, '', `${qs ? `/?${qs}` : '/'}${window.location.hash}`);
    }
    if (auth === 'error') {
      pushToast('Google sign-in failed', 'Please try again, or use email and password.', 'error');
      setSessionCheckDone(true);
      setView('auth');
      return;
    }
    if (state.isDemo) {
      setSessionCheckDone(true);
      return;
    }
    let cancelled = false;
    fetch('/api/auth/google/session')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (!data?.authenticated || !data.email) return;
        authenticateWithGoogle({ name: data.name || '', email: data.email, picture: data.picture });
        // Respect the deep link the user loaded/navigated to; only fall
        // back to the dashboard when there is no protected target.
        const target = viewFromHash();
        if (target && target !== 'landing' && target !== 'auth') {
          setViewState(target);
        } else if (!target || target === 'auth') {
          setView('dashboard');
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setSessionCheckDone(true);
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persistent sign-out: protected views are unreachable while signed out,
  // including after a reload or via landing "Get Started". Waits for the
  // session check so a restored Google session keeps its deep link.
  useEffect(() => {
    if (!sessionCheckDone) return;
    if (view !== 'landing' && view !== 'auth' && !state.isDemo && !state.user.isAuthenticated) {
      pendingViewRef.current = view;
      setView('auth');
    }
  }, [view, state.isDemo, state.user.isAuthenticated, sessionCheckDone]);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [composerInitialDate, setComposerInitialDate] = useState<string | undefined>(undefined);
  const [composerIdea, setComposerIdea] = useState<any>(null);
  const [visitedViews, setVisitedViews] = useState<Set<AppView>>(() => new Set());
  const [viewLoading, setViewLoading] = useState(true);

  useEffect(() => {
    if (view === 'landing' || view === 'auth') {
      setViewLoading(false);
      return;
    }
    if (visitedViews.has(view)) {
      setViewLoading(false);
      return;
    }
    setViewLoading(true);
    const timer = window.setTimeout(() => {
      setViewLoading(false);
      setVisitedViews((prev) => {
        const next = new Set(prev);
        next.add(view);
        return next;
      });
    }, 160);
    return () => window.clearTimeout(timer);
  }, [view, visitedViews]);

  // Scope projects and derived data by the active workspace
  const wsProjects = useMemo(
    () =>
      state.projects.filter(
        (p) => (p.workspaceId || DEFAULT_WORKSPACE_ID) === state.activeWorkspaceId
      ),
    [state.projects, state.activeWorkspaceId]
  );
  const wsProjectIds = useMemo(() => new Set(wsProjects.map((p) => p.id)), [wsProjects]);
  const wsPosts = useMemo(
    () => state.posts.filter((p) => wsProjectIds.has(p.projectId)),
    [state.posts, wsProjectIds]
  );
  const wsInbox = useMemo(
    () => state.inbox.filter((i) => wsProjectIds.has(i.projectId)),
    [state.inbox, wsProjectIds]
  );
  const wsFolders = useMemo(
    () => state.folders.filter((f) => wsProjectIds.has(f.projectId)),
    [state.folders, wsProjectIds]
  );
  const wsDetections = useMemo(
    () => state.detections.filter((d) => wsProjectIds.has(d.projectId)),
    [state.detections, wsProjectIds]
  );
  const wsDrafts = useMemo(
    () => state.drafts.filter((d) => wsProjectIds.has(d.projectId)),
    [state.drafts, wsProjectIds]
  );

  const wsIdeas = (state.ideas||[]).filter(i=>i.workspaceId===state.activeWorkspaceId);
  const wsSignatures=(state.signatures||[]).filter(i=>i.workspaceId===state.activeWorkspaceId);
  const wsHashtagGroups=(state.hashtagGroups||[]).filter(i=>i.workspaceId===state.activeWorkspaceId);
  const wsLabels=(state.labels||[]).filter(i=>i.workspaceId===state.activeWorkspaceId);
  const wsVoices=(state.brandVoices||[]).filter(i=>i.workspaceId===state.activeWorkspaceId);
  const wsAlbums=(state.mediaAlbums||[]).filter(i=>i.workspaceId===state.activeWorkspaceId);
  const activeWorkspace=state.workspaces.find(w=>w.id===state.activeWorkspaceId);

  // Global project switcher scope (reset if project/workspace changes away)
  const effectiveProjectId =
    selectedProjectId !== 'all' && wsProjects.some((p) => p.id === selectedProjectId)
      ? selectedProjectId
      : 'all';
  const inScope = (projectId: string) => effectiveProjectId === 'all' || projectId === effectiveProjectId;
  const scopedProjects = wsProjects.filter((p) => inScope(p.id));
  const scopedPosts = wsPosts.filter((p) => inScope(p.projectId));
  const scopedInbox = wsInbox.filter((i) => inScope(i.projectId));
  const scopedFolders = wsFolders.filter((f) => inScope(f.projectId));
  const scopedDetections = wsDetections.filter((d) => inScope(d.projectId));
  const scopedDrafts = wsDrafts.filter((d) => inScope(d.projectId));
  // Recent Activity + notifications: workspace-scoped always; when a project
  // is selected, only that project's items (unstamped legacy items were
  // pinned to their saved workspace on load).
  const wsActivities = state.activities.filter(
    (ev) => !ev.workspaceId || ev.workspaceId === state.activeWorkspaceId
  );
  const scopedActivities =
    effectiveProjectId === 'all'
      ? wsActivities
      : wsActivities.filter((ev) => ev.projectId === effectiveProjectId);
  const wsNotifications = state.notificationItems.filter(
    (n) => !n.workspaceId || n.workspaceId === state.activeWorkspaceId
  );
  const scopedNotifications =
    effectiveProjectId === 'all'
      ? wsNotifications
      : wsNotifications.filter((n) => n.projectId === effectiveProjectId);

  const failedCount = wsPosts.filter((p) => p.status === 'failed').length;
  const attentionCount = wsInbox.filter(
    (i) => !i.hasVideo || !i.hasCover || !i.hasCaption || i.status === 'needs_review'
  ).length;
  const postsUsed = state.posts.length;
  const storageUsedGb = 0; // real usage only; no estimated numbers
  const teamUsed = state.team.length;
  const connectedAccountsCount = state.integrations.filter((i) => i.connected).length;

  const openSettingsTab = (tab: SettingsTab) => {
    setSettingsTab(tab);
    setViewState('settings');
    window.history.pushState(null, '', `#/settings/${tab}`);
  };

  const openComposerForDate = (dateKey: string) => {
    setComposerInitialDate(dateKey);
    setView('composer');
  };

  const handleSignOut = () => {
    signOutUser();
    setView('landing');
  };

  if (view === 'landing') {
    return (
      <>
        <LandingPage
          onNavigate={setView}
          isAuthenticated={state.user.isAuthenticated}
          onViewDemo={() => {
            loadDemoWorkspace();
            setView('dashboard');
          }}
        />
        <ToastViewport toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (view === 'auth') {
    return (
      <>
        <AuthScreen
          onBack={() => setView('landing')}
          onToast={pushToast}
          onAuthenticate={authenticateLocalUser}
          onSuccess={() => setView(pendingViewRef.current ?? 'dashboard')}
        />
        <ToastViewport toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <AppShell
        activeView={view}
        onNavigate={(next) => {
          if (next === 'composer') setComposerInitialDate(undefined);
          setView(next);
        }}
        onOpenSettingsTab={openSettingsTab}
        onSignOut={handleSignOut}
        user={state.user}
        workspaces={state.workspaces}
        activeWorkspaceId={state.activeWorkspaceId}
        onSwitchWorkspace={(id) => { setSelectedProjectId('all'); switchWorkspace(id); }}
        onCreateWorkspace={createWorkspace}
        onRenameWorkspace={renameWorkspace}
        billing={state.billing}
        projects={wsProjects}
        posts={wsPosts}
        notificationItems={scopedNotifications}
        onMarkNotificationRead={markNotificationRead}
        onMarkAllNotificationsRead={markAllNotificationsRead}
        postsUsed={postsUsed}
        failedCount={failedCount}
        attentionCount={attentionCount}
        onPublishDuePost={publishDuePost}
        selectedProjectId={effectiveProjectId}
        onSelectProject={setSelectedProjectId}
        isDemo={Boolean(state.isDemo)}
      >
        {viewLoading ? (
          <ViewSkeleton />
        ) : (
          <>
            {view === 'dashboard' && (
              <DashboardView
                user={state.user}
                projects={scopedProjects}
                posts={scopedPosts}
                inbox={scopedInbox}
                activities={scopedActivities}
                onNavigate={setView}
                onOpenNewProject={() => setWizardOpen(true)}
              />
            )}

            {view === 'content' && (
              <ContentProjectsView
                projects={scopedProjects}
                posts={wsPosts}
                allProjects={wsProjects}
                onToggleActive={toggleProjectActive}
                onSkipNext={skipNextVideo}
                onUpdateProject={updateProject}
                onDeleteProject={deleteProject}
                onOpenWizard={() => setWizardOpen(true)}
              />
            )}

            {view === 'library' && (
              <ContentLibraryView
                packages={scopedInbox}
                projects={wsProjects}
                posts={scopedPosts}
                drafts={scopedDrafts}
                onOpenAutomation={() => setView('automation')}
                onOpenComposer={() => {
                  setComposerInitialDate(undefined);
                  setView('composer');
                }}
                albums={wsAlbums} voices={wsVoices} onSaveAlbum={saveMediaAlbum} onDeleteAlbum={deleteMediaAlbum}
                onAddAlbumItem={addAlbumItem} onDeleteAlbumItem={deleteAlbumItem} onSaveVoice={saveBrandVoice} onDeleteVoice={deleteBrandVoice}
              />
            )}

            {view === 'ideas' && (
              <IdeasView ideas={wsIdeas} projects={wsProjects} team={state.team} currentUser={state.user.name} onSave={saveIdea} onDelete={deleteIdea}
                onSendToComposer={(idea)=>{setComposerIdea(idea); setComposerInitialDate(undefined); setView('composer');}} />
            )}

            {view === 'composer' && (
              wsProjects.length === 0 ? (
                <div className="card-surface p-12 text-center space-y-3 max-w-xl mx-auto">
                  <h1 className="font-display text-xl font-bold text-[#0A1128]">
                    Create a project before composing
                  </h1>
                  <p className="text-sm text-[#64748B]">
                    This workspace does not have any projects yet. Create your first project so
                    posts can be linked to its channels and schedule.
                  </p>
                  <button
                    type="button"
                    onClick={() => setWizardOpen(true)}
                    className="px-5 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-sm font-semibold min-h-[44px]"
                  >
                    Create First Project
                  </button>
                </div>
              ) : (
                <ComposerView
                  projects={scopedProjects}
                  drafts={scopedDrafts}
                  initialDate={composerInitialDate}
                  onSchedulePost={createManualPost}
                  onSaveDraft={saveDraft}
                  onDeleteDraft={deleteDraft}
                  onGoToQueue={() => setView('queue')}
                  onGoToCalendar={() => setView('calendar')}
                  signatures={wsSignatures} hashtagGroups={wsHashtagGroups} labels={wsLabels} brandVoices={wsVoices}
                  defaultPostingTimes={activeWorkspace?.defaultPostingTimes||[]} initialIdea={composerIdea}
                  onSaveSignature={saveSignature} onDeleteSignature={deleteSignature}
                  onSaveHashtagGroup={saveHashtagGroup} onDeleteHashtagGroup={deleteHashtagGroup}
                  onSaveLabel={saveLabel} onDeleteLabel={deleteLabel} onRenameLabel={renameLabel}
                />
              )
            )}

            {view === 'calendar' && (
              <CalendarView
                posts={scopedPosts}
                projects={wsProjects}
                onOpenComposerForDate={openComposerForDate}
                onRetry={retryPost}
                onReschedule={(id,dateKey)=>{const post=wsPosts.find(x=>x.id===id);return post?updateQueuedPost(id,{dateKey,timeSlot:post.timeSlot}):false;}}
              />
            )}

            {view === 'queue' && (
              <QueueView
                posts={scopedPosts}
                projects={wsProjects}
                integrations={state.integrations}
                onRetry={retryPost}
                onMarkPublished={markPostPublished}
                onDelete={deletePost}
                onUpdatePost={updateQueuedPost}
                onSetPostStatus={setQueuedPostStatus}
                onOpenComposer={() => {
                  setComposerInitialDate(undefined);
                  setView('composer');
                }}
                onOpenAutomation={() => setView('automation')}
                onBulkImport={bulkImportPosts}
              />
            )}

            {view === 'analytics' && (
              <AnalyticsView posts={scopedPosts} activities={scopedActivities} />
            )}

            {view === 'automation' && (
              <AutomationView
                projects={scopedProjects}
                automation={state.automation}
                rules={state.automationRules}
                folders={scopedFolders}
                detections={scopedDetections}
                inbox={scopedInbox}
                onUpdateAutomation={updateAutomation}
                onToggleRule={toggleAutomationRule}
                onRunScan={runDriveScan}
                onApprovePackage={approveInboxPackage}
                onRejectPackage={rejectInboxPackage}
                onFixPackage={fixInboxPackage}
                onSetPackageStatus={setInboxPackageStatus}
                onScheduleDriveSet={scheduleDriveSet}
              />
            )}

            {view === 'team' && (
              <TeamView
                team={state.team}
                projects={wsProjects}
                onInvite={inviteTeamMember}
                onUpdateRole={updateMemberRole}
                onRemove={removeTeamMember}
              />
            )}

            {view === 'integrations' && (
              <IntegrationsView
                projects={wsProjects}
                workspaceId={state.activeWorkspaceId}
                integrations={state.integrations}
                onToggleIntegration={toggleIntegration}
                onPushToast={pushToast}
              />
            )}

            {view === 'mapping' && (
              <ProjectMappingView
                projects={wsProjects}
                workspaceId={state.activeWorkspaceId}
                onUpdateProject={updateProject}
                onPushToast={pushToast}
              />
            )}

            {view === 'settings' && (
              <SettingsBillingView
                tab={settingsTab}
                onTabChange={openSettingsTab}
                user={state.user}
                billing={state.billing}
                notifications={state.notifications}
                connectedAccountsCount={connectedAccountsCount}
                postsUsed={postsUsed}
                storageUsedGb={storageUsedGb}
                teamUsed={teamUsed}
                onUpdateProfile={updateUserProfile}
                onUpdateNotifications={updateNotifications}
                onUpgradePlan={upgradePlan}
                onDisconnectAllAccounts={disconnectAllAccounts}
                onResetDemo={state.isDemo ? resetDemoData : undefined}
                onSignOut={handleSignOut}
                isDemo={Boolean(state.isDemo)}
                defaultPostingTimes={activeWorkspace?.defaultPostingTimes||[]}
                onSetPostingTimes={setWorkspacePostingTimes}
              />
            )}
          </>
        )}
      </AppShell>

      <CreateProjectWizardModal
        projects={wsProjects}
        workspaceId={state.activeWorkspaceId}
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onCreate={(payload) => {
          createProject(payload);
          setView('content');
        }}
      />

      <OnboardingModal
        open={state.user.isAuthenticated && !state.isDemo && !state.onboardingCompleted}
        onSkip={completeOnboarding}
        onOpenCreateProject={() => {
          completeOnboarding();
          setWizardOpen(true);
        }}
        onOpenIntegrations={() => {
          completeOnboarding();
          setView('integrations');
        }}
        onOpenAutomation={() => {
          completeOnboarding();
          setView('automation');
        }}
      />

      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
