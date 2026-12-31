export type Platform = 'youtube' | 'instagram' | 'facebook' | 'tiktok';

export type AppView =
  | 'landing'
  | 'auth'
  | 'dashboard'
  | 'content'
  | 'library'
  | 'composer'
  | 'calendar'
  | 'queue'
  | 'analytics'
  | 'automation'
  | 'team'
  | 'integrations'
  | 'mapping'
  | 'ideas'
  | 'settings';

export type SettingsTab = 'profile' | 'billing' | 'notifications' | 'workspace';

export type PostStatus = 'scheduled' | 'publishing' | 'published' | 'failed' | 'draft' | 'paused' | 'skipped';

export type InboxPackageStatus =
  | 'detected'
  | 'processing'
  | 'needs_review'
  | 'ready'
  | 'approved'
  | 'scheduled'
  | 'publishing'
  | 'published'
  | 'rejected';

export type TeamRole = 'Owner' | 'Admin' | 'Manager' | 'Editor' | 'Viewer';

export type IntegrationStatus = 'connected' | 'setup_pending' | 'approval_pending';

export interface Workspace {
  id: string;
  name: string;
  createdAt: string;
  defaultPostingTimes?: string[];
}

export type IdeaStatus = 'idea' | 'drafting' | 'ready' | 'done';
export interface IdeaNote { id:string; author:string; text:string; createdAt:string; }
export interface ContentIdea { id:string; workspaceId:string; projectId?:string; title:string; notes:string; status:IdeaStatus; labels:string[]; assignee?:string; ideaNotes?:IdeaNote[]; createdAt:string; updatedAt:string; }
export interface LinkPreview { url:string; title?:string; description?:string; image?:string; siteName?:string; }
export type PublishMode='publish'|'schedule'|'auto'|'recycle'|'draft';
export interface CaptionSignature { id:string; workspaceId:string; name:string; text:string; }
export interface HashtagGroup { id:string; workspaceId:string; name:string; hashtags:string; }
export interface ContentLabel { id:string; workspaceId:string; name:string; color:string; }
export interface BrandVoice { id:string; workspaceId:string; name:string; tone:string; audience:string; doList:string; dontList:string; sampleCaption:string; }
export interface MediaAlbumItem { id:string; name:string; url:string; kind:'image'|'video'|'link'; addedAt:string; }
export interface MediaAlbum { id:string; workspaceId:string; name:string; items:MediaAlbumItem[]; createdAt:string; }
export interface RecurrenceRule { frequency:'daily'|'weekly'; occurrences:number; }

// --- Multi-account connections ---------------------------------------------
// One workspace can connect many accounts per provider (several Gmails,
// Facebook logins, TikToks). Each project binds to the exact connection +
// target it publishes to, so projects never share the wrong channel.
export type ConnectionProvider = 'google' | 'meta' | 'tiktok';

export interface ConnectionSummary {
  id: string; // `${provider}:${accountId}`
  provider: ConnectionProvider;
  accountId: string;
  accountLabel: string; // email / FB name / @tiktok
  label: string; // user-chosen, e.g. "Showstopper Gmail"
  email?: string | null;
  channels?: { id: string; title: string }[]; // google: YouTube channels
  driveUser?: { displayName?: string | null; emailAddress?: string | null } | null;
  user?: { id?: string; name?: string | null; username?: string | null; displayName?: string | null } | null;
  pages?: { id: string; name: string }[]; // meta
  instagram?: { id: string; username: string | null; pageId?: string; pageName: string }[];
  tokenExpired?: boolean;
}

export interface ChannelBindings {
  youtube?: { connectionId: string; channelId: string; channelTitle: string };
  facebook?: { connectionId: string; pageId: string; pageName: string };
  instagram?: { connectionId: string; igId: string; username: string };
  tiktok?: { connectionId: string; openId: string; username: string };
  drive?: { connectionId: string; accountLabel: string; folderId: string; folderName: string };
}

export interface Project {
  id: string;
  workspaceId?: string;
  name: string;
  slug: string;
  description: string;
  platforms: Platform[];
  totalSets: number;
  publishedSets: number;
  nextVideoNumber: number;
  paddingDigits: number;
  postingTimes: string[];
  active: boolean;
  driveFolder: string;
  driveSubfolders?: {
    videos: string;
    covers: string;
    captions: string;
  };
  accentColor: string;
  thumbnail: string;
  defaultCaptionFooter: string;
  timezone: string;
  channelBindings?: ChannelBindings;
  autoDetect?: boolean;
  requireApproval?: boolean;
}

export interface QueuedPost {
  id: string;
  packageKey: string;
  packageId?: string;
  projectId: string;
  projectName: string;
  videoNumber: number;
  assetCode: string;
  title: string;
  caption: string;
  platform: Platform;
  platforms: Platform[];
  scheduledFor: string;
  dateKey: string;
  timeSlot: string;
  status: PostStatus;
  thumbnail: string;
  source: 'drive-auto' | 'inbox-approved' | 'manual' | 'drive-scheduled' | 'csv-import';
  platformCaptions?: Partial<Record<Platform, string>>;
  driveFileId?: string;
  coverFileId?: string;
  // Multi-account routing: exact connection + target chosen for this post.
  connectionId?: string;
  driveConnectionId?: string;
  channelId?: string;
  pageId?: string;
  igId?: string;
  publishAttemptedAt?: string;
  publishedUrl?: string;
  errorMessage?: string;
  views?: number;
  engagement?: number;
  labels?: string[];
  firstComment?: string;
  recurrence?: RecurrenceRule;
  linkPreview?: LinkPreview;
  publishMode?: PublishMode;
}

export interface DraftPost {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  caption: string;
  platforms: Platform[];
  date: string;
  time: string;
  thumbnail: string;
  updatedAt: string;
  labels?: string[];
  firstComment?: string;
  platformCaptions?: Partial<Record<Platform, string>>;
  linkPreview?: LinkPreview;
}

export interface DriveFolderMonitor {
  id: string;
  projectId: string;
  projectName: string;
  path: string;
  subfolders: {
    videos: number;
    covers: number;
    captions: number;
  };
  lastSyncedAt: string;
  status: 'synced' | 'syncing' | 'attention';
}

export interface DriveDetection {
  id: string;
  projectId: string;
  projectName: string;
  assetCode: string;
  timestamp: string;
  fileName: string;
  fileType: 'video' | 'cover' | 'caption';
  action: string;
}

export interface SmartInboxPackage {
  id: string;
  packageKey: string;
  projectId: string;
  projectName: string;
  assetCode: string;
  thumbnail: string;
  title: string;
  captionPreview: string;
  hasVideo: boolean;
  hasCover: boolean;
  hasCaption: boolean;
  videoFile?: string;
  coverFile?: string;
  captionFile?: string;
  detectedAt: string;
  status: InboxPackageStatus;
  approved: boolean;
  scheduledDate?: string;
  scheduledTime?: string;
  scheduledPlatforms?: Platform[];
  rejectReason?: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: TeamRole;
  avatar?: string;
  initials: string;
  projectsAccess: string[];
  lastActive: string;
  status: 'active' | 'pending';
}

export interface IntegrationItem {
  id: 'youtube' | 'instagram' | 'facebook' | 'tiktok' | 'google-drive';
  name: string;
  category: string;
  description: string;
  status: IntegrationStatus;
  statusLabel: string;
  note: string;
  connected: boolean;
  accountHandle: string;
  lastSynced: string;
  linkedProjects: number;
  permissions: string[];
}

export interface ActivityEvent {
  id: string;
  workspaceId?: string;
  projectId?: string;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
  type: 'publish' | 'drive' | 'schedule' | 'team' | 'project';
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

export interface AutomationConfig {
  connectedEmail: string;
  autoDetect: boolean;
  requireApproval: boolean;
  autoAssignSlots: boolean;
  notifyMissingAssets: boolean;
  pollingIntervalMinutes: number;
}

export interface NotificationSettings {
  missingAssets: boolean;
  failedPublishes: boolean;
  weeklyDigest: boolean;
  inboxApprovals: boolean;
}

export type PlanTier = 'Free' | 'Creator' | 'Pro' | 'Agency';

export interface BillingState {
  plan: PlanTier;
  renewalDate: string;
  postsLimit: number;
  storageLimitGb: number;
  teamLimit: number;
}

export interface UserProfile {
  name: string;
  email: string;
  role: TeamRole;
  avatar: string;
  workspaceName: string;
  timezone: string;
  isAuthenticated: boolean;
  authProvider?: 'google' | 'local';
}

export interface AutomationRule {
  id: string;
  title: string;
  trigger: string;
  action: string;
  description: string;
  enabled: boolean;
}

export interface NotificationItem {
  id: string;
  workspaceId?: string;
  projectId?: string;
  title: string;
  detail: string;
  timestamp: string;
  read: boolean;
  type: 'info' | 'success' | 'warning';
}

export interface LocalAuthAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface RelayraState {
  user: UserProfile;
  workspaces: Workspace[];
  activeWorkspaceId: string;
  projects: Project[];
  posts: QueuedPost[];
  drafts: DraftPost[];
  folders: DriveFolderMonitor[];
  detections: DriveDetection[];
  inbox: SmartInboxPackage[];
  team: TeamMember[];
  integrations: IntegrationItem[];
  activities: ActivityEvent[];
  automation: AutomationConfig;
  automationRules: AutomationRule[];
  notifications: NotificationSettings;
  notificationItems: NotificationItem[];
  billing: BillingState;
  ideas: ContentIdea[];
  signatures: CaptionSignature[];
  hashtagGroups: HashtagGroup[];
  labels: ContentLabel[];
  brandVoices: BrandVoice[];
  mediaAlbums: MediaAlbum[];
  onboardingCompleted: boolean;
  isDemo?: boolean;
  lastUpdated: string;
}
