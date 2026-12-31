import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Bell,
  Calendar,
  Check,
  CheckCheck,
  ChevronDown,
  CreditCard,
  FolderKanban,
  FolderSync,
  HelpCircle,
  LayoutGrid,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Sun,
  MoreHorizontal,
  PenSquare,
  Pencil,
  PlugZap,
  Plus,
  Search,
  Settings,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { RelayraLogo } from './BrandIcons';
import { Modal } from './UiPrimitives';
import type {
  AppView,
  BillingState,
  NotificationItem,
  Project,
  QueuedPost,
  SettingsTab,
  UserProfile,
  Workspace,
} from '../types';

interface NavItem {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'content', label: 'Content', icon: FolderKanban },
  { id: 'library', label: 'Library', icon: LayoutGrid },
  { id: 'ideas', label: 'Ideas', icon: LayoutGrid },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'automation', label: 'Automation', icon: FolderSync },
  { id: 'team', label: 'Team', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SECONDARY_LINKS: NavItem[] = [
  { id: 'composer', label: 'Composer', icon: PenSquare },
  { id: 'queue', label: 'Publishing Queue', icon: ListChecks },
  { id: 'integrations', label: 'Connections Center', icon: PlugZap },
  { id: 'mapping', label: 'Project Mapping', icon: FolderKanban },
];

export const VIEW_TITLES: Record<AppView, { title: string; section: string }> = {
  landing: { title: 'Overview', section: 'RELAYRA' },
  auth: { title: 'Sign In', section: 'RELAYRA' },
  dashboard: { title: 'Dashboard', section: 'Workspace' },
  content: { title: 'Content Projects', section: 'Workspace' },
  library: { title: 'Content Library', section: 'Workspace' },
  ideas: { title: 'Ideas Board', section: 'Workspace' },
  composer: { title: 'Composer', section: 'Publishing' },
  calendar: { title: 'Calendar', section: 'Publishing' },
  queue: { title: 'Publishing Queue', section: 'Publishing' },
  analytics: { title: 'Analytics', section: 'Insights' },
  automation: { title: 'Google Drive Automation', section: 'Automation' },
  team: { title: 'Team & Permissions', section: 'Workspace' },
  integrations: { title: 'Connections Center', section: 'Workspace' },
  mapping: { title: 'Project Account Mapping', section: 'Workspace' },
  settings: { title: 'Settings & Billing', section: 'Workspace' },
};

export function AppShell({
  activeView,
  onNavigate,
  onOpenSettingsTab,
  onSignOut,
  user,
  workspaces,
  activeWorkspaceId,
  onSwitchWorkspace,
  onCreateWorkspace,
  onRenameWorkspace,
  billing,
  projects,
  posts,
  notificationItems,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  postsUsed,
  failedCount,
  attentionCount,
  onPublishDuePost,
  selectedProjectId = 'all',
  onSelectProject,
  isDemo = false,
  children,
}: {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onOpenSettingsTab: (tab: SettingsTab) => void;
  onSignOut: () => void;
  user: UserProfile;
  workspaces: Workspace[];
  activeWorkspaceId: string;
  onSwitchWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: (name: string) => void;
  onRenameWorkspace: (workspaceId: string, name: string) => void;
  billing: BillingState;
  projects: Project[];
  posts: QueuedPost[];
  notificationItems: NotificationItem[];
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  postsUsed: number;
  failedCount: number;
  attentionCount: number;
  onPublishDuePost?: (postId: string) => void;
  selectedProjectId?: string;
  onSelectProject?: (projectId: string) => void;
  isDemo?: boolean;
  children: React.ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [wsMenuOpen, setWsMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [helpOpen,setHelpOpen]=useState(false);
  const [dark,setDark]=useState(()=>{try{return localStorage.getItem('relayra-theme')==='dark';}catch{return false;}});
  useEffect(()=>{document.documentElement.classList.toggle('dark',dark);try{localStorage.setItem('relayra-theme',dark?'dark':'light');}catch{}},[dark]);

  // Create / Rename workspace modal
  const [wsModalMode, setWsModalMode] = useState<'create' | 'rename' | null>(null);
  const [wsInput, setWsInput] = useState('');
  const [wsError, setWsError] = useState('');

  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0];

  // Scheduler checker: every 60s, publish due YouTube/Facebook queue items that
  // carry a Drive file. Ref-set + store claim prevent duplicates.
  const postsRef = useRef(posts);
  postsRef.current = posts;
  const publishDueRef = useRef(onPublishDuePost);
  publishDueRef.current = onPublishDuePost;
  const attemptedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const check = () => {
      const now = Date.now();
      for (const post of postsRef.current) {
        if (
          post.status === 'scheduled' &&
          (post.platform === 'youtube' || post.platform === 'facebook') &&
          post.driveFileId &&
          !post.publishAttemptedAt &&
          new Date(post.scheduledFor).getTime() <= now &&
          !attemptedRef.current.has(post.id)
        ) {
          attemptedRef.current.add(post.id);
          publishDueRef.current?.(post.id);
        }
      }
    };
    check();
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  // Global keyboard shortcuts: "n" -> Composer, "/" -> focus Search, "Escape" -> close popovers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isTyping =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        Boolean(target?.isContentEditable);

      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setWsMenuOpen(false);
        setShortcutsOpen(false);
        setHelpOpen(false);
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        onNavigate('composer');
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        onNavigate('composer');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onNavigate]);

  // Lock background scroll while the mobile drawer is open.
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { projects: [] as Project[], posts: [] as QueuedPost[] };
    return {
      projects: projects.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.driveFolder.toLowerCase().includes(q)
      ),
      posts: posts
        .filter(
          (post) =>
            post.title.toLowerCase().includes(q) ||
            post.projectName.toLowerCase().includes(q) ||
            post.platform.toLowerCase().includes(q)
        )
        .slice(0, 5),
    };
  }, [searchQuery, projects, posts]);

  const unreadCount = notificationItems.filter((n) => !n.read).length;

  const handleNav = (view: AppView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
    setWsMenuOpen(false);
  };

  const openCreateWs = () => {
    setWsInput('');
    setWsError('');
    setWsMenuOpen(false);
    setWsModalMode('create');
  };

  const openRenameWs = () => {
    setWsInput(activeWorkspace?.name || '');
    setWsError('');
    setWsMenuOpen(false);
    setWsModalMode('rename');
  };

  const submitWsModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (wsInput.trim().length < 2) {
      setWsError('Enter a workspace name (at least 2 characters).');
      return;
    }
    if (wsModalMode === 'create') {
      onCreateWorkspace(wsInput.trim());
    } else if (wsModalMode === 'rename' && activeWorkspace) {
      onRenameWorkspace(activeWorkspace.id, wsInput.trim());
    }
    setWsModalMode(null);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full max-h-dvh overflow-y-auto overscroll-contain bg-[#0A1128] text-white">
      {/* Brand: Logo click -> Landing Page */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/[0.07] shrink-0">
        <button
          type="button"
          onClick={() => handleNav('landing')}
          title="Open Landing Page"
          aria-label="RELAYRA — Open landing page"
          className="flex items-center hover:opacity-90 transition-opacity rounded-lg"
        >
          <RelayraLogo tone="light" />
        </button>
        {isDemo && (
          <span className="ml-auto lg:ml-2 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[11px] font-semibold">
            Demo
          </span>
        )}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Workspace Switcher */}
      <div className="px-3 pt-3 pb-1 relative">
        <button
          type="button"
          onClick={() => setWsMenuOpen((v) => !v)}
          aria-expanded={wsMenuOpen}
          aria-label="Switch workspace"
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#121D3D] hover:bg-[#18264F] border border-[#1E2E58] text-left transition-colors min-h-[44px]"
        >
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Workspace
            </p>
            <p className="text-xs font-semibold text-white truncate">
              {activeWorkspace?.name || user.workspaceName}
            </p>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
              wsMenuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {wsMenuOpen && (
          <div className="mt-1.5 rounded-xl bg-[#121D3D] border border-[#1E2E58] shadow-xl overflow-hidden z-40">
            <div className="max-h-40 overflow-y-auto divide-y divide-white/[0.06]">
              {workspaces.map((ws) => {
                const isActive = ws.id === activeWorkspaceId;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => {
                      onSwitchWorkspace(ws.id);
                      setWsMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs hover:bg-white/[0.06] text-left min-h-[40px]"
                  >
                    <span
                      className={`truncate ${
                        isActive ? 'text-[#16C784] font-semibold' : 'text-slate-200'
                      }`}
                    >
                      {ws.name}
                    </span>
                    {isActive && <Check className="w-3.5 h-3.5 text-[#16C784] shrink-0" />}
                  </button>
                );
              })}
            </div>
            <div className="border-t border-white/[0.08] p-1.5 flex flex-col gap-0.5">
              <button
                type="button"
                onClick={openCreateWs}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-200 hover:bg-white/[0.08] min-h-[36px]"
              >
                <Plus className="w-3.5 h-3.5 text-[#16C784]" />
                Create workspace
              </button>
              <button
                type="button"
                onClick={openRenameWs}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-200 hover:bg-white/[0.08] min-h-[36px]"
              >
                <Pencil className="w-3.5 h-3.5 text-slate-400" />
                Rename current
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Nav Links */}
      <nav aria-label="Primary sidebar navigation" className="flex-1 px-3 py-3 space-y-4">
        <div className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-[42px] ${
                  active
                    ? 'bg-[#16C784] text-[#0A1128] font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4.5 h-4.5 shrink-0" />
                  <span className="break-words leading-snug">{item.label}</span>
                </span>
                {item.id === 'automation' && attentionCount > 0 && (
                  <span
                    className={`text-[11px] font-semibold px-1.5 py-0.5 rounded tabular-nums ${
                      active ? 'bg-[#0A1128]/15 text-[#0A1128]' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {attentionCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="pt-4 border-t border-white/[0.07]">
          <p className="px-3 mb-2 text-[11px] font-semibold text-slate-400 tracking-wide">
            Tools
          </p>
          <div className="space-y-1">
            {SECONDARY_LINKS.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-[42px] ${
                    active
                      ? 'bg-[#16C784] text-[#0A1128] font-semibold'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4.5 h-4.5 shrink-0" />
                    <span className="break-words leading-snug">{item.label}</span>
                  </span>
                  {item.id === 'queue' && failedCount > 0 && (
                    <span
                      className={`text-[11px] font-semibold px-1.5 py-0.5 rounded tabular-nums ${
                        active ? 'bg-[#0A1128]/15 text-[#0A1128]' : 'bg-red-500/20 text-red-300'
                      }`}
                    >
                      {failedCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Plan Card using real usage count */}
      <div className="p-3 shrink-0 space-y-3 max-lg:hidden">
        <div className="rounded-xl bg-[#121D3D] border border-[#1E2E58] p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">{billing.plan} Tier</span>
            <Sparkles className="w-4 h-4 text-[#16C784]" />
          </div>
          <p className="mt-1.5 text-xs text-slate-300 leading-relaxed tabular-nums">
            {isDemo
              ? `Demo sample: ${postsUsed} / ${billing.postsLimit} queue entries — not your real usage.`
              : `${postsUsed} / ${billing.postsLimit} queue entries used.`}
          </p>
          <div className="mt-3 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#16C784] rounded-full transition-all"
              style={{
                width: `${Math.min(
                  100,
                  Math.round((postsUsed / Math.max(1, billing.postsLimit)) * 100)
                )}%`,
              }}
            />
          </div>
          <div className="mt-3 space-y-2.5">
            {[
              {label:'Queue entries',used:postsUsed,limit:billing.postsLimit},
              {label:'Projects',used:projects.length,limit:Math.max(projects.length, billing.plan==='Free'?3:billing.plan==='Creator'?10:50)},
              {label:'Scheduled',used:posts.filter(x=>x.status==='scheduled').length,limit:billing.postsLimit},
              {label:'Published',used:posts.filter(x=>x.status==='published').length,limit:billing.postsLimit},
            ].map(m=>(
              <div key={m.label}>
                <div className="flex justify-between text-[11px] text-slate-300 tabular-nums"><span>{m.label}</span><span>{m.used} / {m.limit}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden" role="meter" aria-label={`${m.label} usage`} aria-valuenow={m.used} aria-valuemax={m.limit}>
                  <div className={`h-full rounded-full ${m.used>=m.limit?'bg-red-400':'bg-[#16C784]'}`} style={{width:`${Math.min(100,Math.round(m.used/Math.max(1,m.limit)*100))}%`}}/></div>
              </div>))}
          </div>
          <button
            type="button"
            onClick={() => {
              onOpenSettingsTab('billing');
              setMobileMenuOpen(false);
            }}
            className="mt-2.5 w-full py-2 px-3 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold transition-colors min-h-[38px]"
          >
            View Plans & Usage
          </button>
        </div>

        {/* User Footer */}
        <button
          type="button"
          onClick={() => {
            onOpenSettingsTab('profile');
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg hover:bg-white/[0.06] transition-colors text-left min-h-[48px]"
        >
          {user.avatar ? (
            <img
              src={user.avatar}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-white/15 shrink-0"
            />
          ) : (
            <span className="w-9 h-9 rounded-full bg-[#16C784] text-[#0A1128] text-xs font-bold flex items-center justify-center shrink-0" aria-hidden="true">
              {(user.name || 'R').slice(0, 2).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">{user.name}</p>
            <p className="text-xs text-slate-300 truncate">{user.role}</p>
          </div>
        </button>
      </div>
    </div>
  );

  const meta = VIEW_TITLES[activeView];

  const mobileTabs: {
    id: AppView | 'more';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
    { id: 'content', label: 'Content', icon: FolderKanban },
    { id: 'queue', label: 'Queue', icon: ListChecks },
    { id: 'automation', label: 'Inbox', icon: FolderSync },
    { id: 'more', label: 'More', icon: MoreHorizontal },
  ];

  const isSecondaryActive = !['dashboard', 'content', 'queue', 'automation'].includes(activeView);

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex overflow-x-hidden">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-[#0A1128]/60 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
          role="presentation"
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="w-[85vw] max-w-xs h-dvh shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Global Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-[#E6EBF1] px-4 sm:px-6 lg:px-8 py-2 sm:h-16 sm:py-0 flex flex-col sm:flex-row sm:items-center justify-center sm:justify-between gap-2 sm:gap-3">
          <div className="flex items-center justify-between gap-3 w-full sm:w-auto sm:flex-1 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0 shrink">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#0A1128] hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden xl:inline text-[#64748B] whitespace-nowrap truncate max-w-[140px]">
                {activeWorkspace?.name || meta.section}
              </span>
              <span className="hidden xl:inline text-slate-300">/</span>
              <span className="font-semibold text-[#0A1128] text-sm sm:text-base leading-tight break-words">{meta.title}</span>
            </div>
          </div>

          {/* Global project switcher: scopes queue/calendar/library/dashboard */}
          <select
            value={selectedProjectId}
            aria-label="Filter by project"
            onChange={(e) => onSelectProject?.(e.target.value)}
            className="hidden sm:block rounded-lg border border-[#E6EBF1] bg-white px-2 py-1.5 text-xs font-semibold text-[#101828] min-h-[38px] w-[160px] shrink-0 truncate"
          >
            <option value="all">All projects</option>
            {projects.map((pr) => (
              <option key={pr.id} value={pr.id}>{pr.name}{pr.active ? '' : ' (paused)'}</option>
            ))}
          </select>

          {/* Global Search Input with "/" shortcut hint */}
          <div ref={searchRef} className="relative flex-1 max-w-sm hidden md:block">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search projects, videos, platforms..."
              aria-label="Global workspace search"
              className="w-full rounded-lg border border-[#E6EBF1] bg-[#F8FAFC] focus:bg-white pl-9 pr-10 py-1.5 text-xs text-[#0A1128] min-h-[38px]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono text-[#64748B] bg-white border border-[#E6EBF1] rounded pointer-events-none"
              >
                /
              </kbd>
            )}

            {searchOpen && searchQuery.trim().length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl border border-[#E6EBF1] shadow-xl overflow-hidden z-40">
                {searchResults.projects.length === 0 && searchResults.posts.length === 0 ? (
                  <p className="p-4 text-xs text-[#64748B] text-center">
                    No matching projects or content found in this workspace.
                  </p>
                ) : (
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#E6EBF1]">
                    {searchResults.projects.length > 0 && (
                      <div className="p-2">
                        <p className="px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                          Projects
                        </p>
                        {searchResults.projects.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleNav('content')}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[#F5F7FA] text-left text-xs"
                          >
                            <span className="font-semibold text-[#0A1128] truncate">{p.name}</span>
                            <span className="text-[#64748B] shrink-0">
                              {p.active ? 'Active' : 'Paused'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.posts.length > 0 && (
                      <div className="p-2">
                        <p className="px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                          Queue Items
                        </p>
                        {searchResults.posts.map((post) => (
                          <button
                            key={post.id}
                            type="button"
                            onClick={() => handleNav('queue')}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[#F5F7FA] text-left text-xs"
                          >
                            <span className="text-[#0A1128] truncate">{post.title}</span>
                            <span className="text-[#64748B] shrink-0">{post.projectName} · {post.platform} · </span><span className="font-mono text-[#64748B] shrink-0">
                              {post.dateKey.slice(5)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={()=>setDark(d=>!d)} aria-label={dark?'Switch to light mode':'Switch to dark mode'} title={dark?'Light mode':'Dark mode'}
              className="inline-flex p-2 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-[#475569] min-h-[40px] min-w-[40px] items-center justify-center">
              {dark?<Sun className="w-4 h-4"/>:<Moon className="w-4 h-4"/>}
            </button>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Help and changelog"
              title="Help & changelog (?)"
              className="inline-flex p-2 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-[#475569] min-h-[40px] min-w-[40px] items-center justify-center"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {/* Notifications Center Bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                aria-label={`Open notifications (${unreadCount} unread)`}
                aria-expanded={notifOpen}
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-[#0A1128] min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#16C784] text-[#0A1128] text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-xl border border-[#E6EBF1] shadow-xl overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-[#E6EBF1] flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-[#0A1128]">Notifications</span>
                      <span className="ml-2 text-[11px] text-[#64748B] tabular-nums">
                        {unreadCount} unread
                      </span>
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllNotificationsRead}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F9D68] hover:text-[#0A1128]"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#E6EBF1]">
                    {notificationItems.length === 0 ? (
                      <p className="p-6 text-xs text-center text-[#64748B]">
                        No notifications yet. Actions you take appear here.
                      </p>
                    ) : (
                      notificationItems.slice(0, 12).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => onMarkNotificationRead(n.id)}
                          className={`w-full text-left px-4 py-3 text-xs space-y-1 transition-colors hover:bg-[#F8FAFC] ${
                            n.read ? 'bg-white' : 'bg-[#E8F9F2]/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`font-semibold leading-snug ${
                                n.read ? 'text-[#475569]' : 'text-[#0A1128]'
                              }`}
                            >
                              {n.title}
                            </span>
                            {!n.read && (
                              <span
                                aria-label="Unread"
                                className="w-2 h-2 rounded-full bg-[#16C784] mt-1 shrink-0"
                              />
                            )}
                          </div>
                          <p className="text-[11px] text-[#64748B] leading-relaxed">{n.detail}</p>
                          <p className="text-[10px] text-[#64748B] tabular-nums">{n.timestamp}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                aria-label="Open profile menu"
                aria-expanded={profileOpen}
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 p-1 pr-2 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 transition-colors min-h-[40px]"
              >
                {user.avatar ? (
                  <img
                    src={user.avatar}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-[#0A1128] text-[#16C784] text-[11px] font-bold flex items-center justify-center shrink-0" aria-hidden="true">
                    {(user.name || 'R').slice(0, 2).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline text-xs font-semibold text-[#0A1128] max-w-[100px] truncate">
                  {user.name.split(' ')[0]}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl border border-[#E6EBF1] shadow-xl overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-[#E6EBF1]">
                    <p className="text-xs font-bold text-[#0A1128] truncate">{user.name}</p>
                    <p className="text-[11px] text-[#64748B] truncate">{user.email}</p>
                  </div>
                  <div className="p-1.5 space-y-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenSettingsTab('profile');
                        setProfileOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#F5F7FA] text-[#0A1128] font-medium"
                    >
                      <User className="w-3.5 h-3.5 text-[#64748B]" />
                      Profile Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenSettingsTab('billing');
                        setProfileOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#F5F7FA] text-[#0A1128] font-medium"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-[#64748B]" />
                      Plans & Usage
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNav('landing')}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#F5F7FA] text-[#0A1128] font-medium"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#64748B]" />
                      Landing Page
                    </button>
                    <div className="my-1 border-t border-[#E6EBF1]" />
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onSignOut();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-red-50 text-red-700 font-medium"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('composer')}
              title="New Post (Shift+N)"
              className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <PenSquare className="w-3.5 h-3.5" />
              New Post
            </button>
          </div>
          </div>

          {/* Phone: project switcher on its own row so long titles never clip */}
          <div className="sm:hidden w-full">
            <select
              value={selectedProjectId}
              aria-label="Filter by project"
              onChange={(e) => onSelectProject?.(e.target.value)}
              className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3 py-2 text-xs font-semibold text-[#101828] min-h-[40px]"
            >
              <option value="all">All projects</option>
              {projects.map((pr) => (
                <option key={pr.id} value={pr.id}>{pr.name}{pr.active ? '' : ' (paused)'}</option>
              ))}
            </select>
          </div>
        </header>

        {/* Scrollable Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 max-w-[1400px] w-full mx-auto min-w-0 overflow-x-clip">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Primary mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-[calc(64px+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-white border-t border-[#E6EBF1] grid grid-cols-5"
      >
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const active =
            tab.id === 'more' ? isSecondaryActive || mobileMenuOpen : activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === 'more') {
                  setMobileMenuOpen(true);
                } else {
                  handleNav(tab.id);
                }
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 leading-none text-[11px] font-medium transition-colors min-h-[44px] ${
                active ? 'text-[#0F9D68]' : 'text-[#64748B]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="leading-none">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Workspace Create/Rename Modal */}
      <Modal
        open={Boolean(wsModalMode)}
        onClose={() => setWsModalMode(null)}
        title={wsModalMode === 'create' ? 'Create Workspace' : 'Rename Workspace'}
        subtitle={
          wsModalMode === 'create'
            ? 'Projects, queues, and inbox items are grouped per workspace.'
            : 'Update the display name for the active workspace.'
        }
      >
        <form onSubmit={submitWsModal} className="space-y-4">
          <div>
            <label
              htmlFor="ws-name-input"
              className="block text-xs font-semibold text-[#0A1128] mb-1.5"
            >
              Workspace name
            </label>
            <input
              id="ws-name-input"
              type="text"
              value={wsInput}
              onChange={(e) => {
                setWsInput(e.target.value);
                if (wsError) setWsError('');
              }}
              placeholder="e.g. Client Media Lab"
              className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm min-h-[44px]"
              autoFocus
            />
          </div>
          {wsError && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {wsError}
            </p>
          )}
          <div className="pt-4 border-t border-[#E6EBF1] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setWsModalMode(null)}
              className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] text-sm font-medium min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-sm font-semibold min-h-[44px]"
            >
              {wsModalMode === 'create' ? 'Create Workspace' : 'Save Name'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={helpOpen} onClose={()=>setHelpOpen(false)} title="Help & Changelog" subtitle="Guides for this workspace and what changed recently.">
        <div className="space-y-5 text-sm">
          <div className="space-y-2">
            <h3 className="font-display font-bold text-[#0A1128]">Quick guides</h3>
            {[
              ['Connect accounts','Connections Center → Add Connection. Each Gmail, Facebook login and TikTok stays separate.'],
              ['Map a project','Project Mapping → choose the exact channel, Page, Instagram, TikTok and Drive folder per project.'],
              ['Schedule content','Composer for one post, Queue → Bulk CSV import for many, or Automation for Drive folders.'],
              ['Reschedule','Calendar → drag a post chip to another day, or edit it in the Queue.'],
            ].map(([t,d])=>(<div key={t} className="rounded-xl border border-[#E6EBF1] p-3"><p className="font-semibold text-[#0A1128]">{t}</p><p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">{d}</p></div>))}
            <button type="button" onClick={()=>{setHelpOpen(false);setShortcutsOpen(true);}} className="text-xs font-semibold underline underline-offset-2">Keyboard shortcuts (Shift+N, ?)</button>
          </div>
          <div className="space-y-2">
            <h3 className="font-display font-bold text-[#0A1128]">Changelog</h3>
            {[
              ['Per-platform captions','Composer preview tabs with a custom caption per platform.'],
              ['Bulk CSV import','Import up to 200 scheduled rows into the Queue with duplicate checks.'],
              ['Calendar views','Month, week, day and feed views, with drag-to-reschedule.'],
              ['Dark mode & shortcuts','Theme toggle in the header; Shift+N opens Composer, ? shows shortcuts.'],
              ['Ideas & brand voices','Ideas board, signatures, hashtag groups, labels and recurring posts.'],
            ].map(([t,d])=>(<div key={t} className="flex gap-2.5"><span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#16C784] shrink-0"/><p className="text-xs leading-relaxed"><strong className="text-[#0A1128]">{t}.</strong> <span className="text-[#64748B]">{d}</span></p></div>))}
          </div>
        </div>
      </Modal>

      {/* Keyboard Shortcuts Help Modal */}
      <Modal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title="Keyboard Shortcuts"
        subtitle="Move faster across your publishing workflow."
      >
        <div className="divide-y divide-[#E6EBF1] text-sm">
          {[
            { key: 'Shift+N', desc: 'Open Composer to create a new post' },
            { key: '?', desc: 'Open keyboard shortcuts' },
            { key: '/', desc: 'Focus global workspace search' },
            { key: 'Esc', desc: 'Close open dropdowns and popovers' },
          ].map((item) => (
            <div key={item.key} className="py-3 flex items-center justify-between gap-4">
              <span className="text-[#334155]">{item.desc}</span>
              <kbd className="px-2.5 py-1 rounded-md border border-[#E6EBF1] bg-[#F5F7FA] font-mono text-xs font-semibold text-[#0A1128]">
                {item.key}
              </kbd>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
