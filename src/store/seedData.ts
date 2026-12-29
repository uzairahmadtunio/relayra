import type {
  ActivityEvent,
  AutomationRule,
  DraftPost,
  DriveDetection,
  DriveFolderMonitor,
  InboxPackageStatus,
  IntegrationItem,
  NotificationItem,
  PlanTier,
  Project,
  QueuedPost,
  RelayraState,
  SmartInboxPackage,
  TeamMember,
  Workspace,
} from '../types';

export const DEFAULT_WORKSPACE_ID = 'ws-default';

/** Owner account: the only account that receives the real-project template workspace. */
export const OWNER_EMAIL = 'uzairahmadtunio786@gmail.com';

/** Strict 24h HH:mm validation (rejects 99:99, 24:00, 9:5, etc.). */
export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function isValidSetRange(totalSets: number, nextVideoNumber: number): boolean {
  return (
    Number.isInteger(totalSets) &&
    Number.isInteger(nextVideoNumber) &&
    totalSets >= 1 &&
    totalSets <= 100000 &&
    nextVideoNumber >= 1 &&
    nextVideoNumber <= totalSets
  );
}

export const ASSETS = {
  avatarUzair: '/src/assets/images/avatar_uzair_1798543402476.jpg',
  thumbAestix: '/src/assets/images/thumb_aestix_007_1798543404057.jpg',
  thumbShowstopper: '/src/assets/images/thumb_showstopper_86_1798543404765.jpg',
  thumbBrandrise: '/src/assets/images/thumb_brandrise_41_1798543404580.jpg',
  thumbNoor: '/src/assets/images/thumb_noor_islam_1798543403800.jpg',
};

export const PLAN_LIMITS: Record<
  PlanTier,
  {
    audience: string;
    postsLimit: number;
    storageLimitGb: number;
    teamLimit: number;
    features: string[];
  }
> = {
  Free: {
    audience: 'For testing your first channel',
    postsLimit: 30,
    storageLimitGb: 25,
    teamLimit: 1,
    features: ['30 scheduled posts / month', '25 GB indexed asset tracking', '1 workspace seat'],
  },
  Creator: {
    audience: 'For solo creators & daily posters',
    postsLimit: 150,
    storageLimitGb: 150,
    teamLimit: 3,
    features: ['150 scheduled posts / month', '150 GB indexed asset tracking', '3 workspace seats'],
  },
  Pro: {
    audience: 'For growing content teams',
    postsLimit: 500,
    storageLimitGb: 500,
    teamLimit: 10,
    features: ['500 scheduled posts / month', '500 GB indexed asset tracking', '10 workspace seats'],
  },
  Agency: {
    audience: 'For multi-brand studios',
    postsLimit: 2500,
    storageLimitGb: 2000,
    teamLimit: 35,
    features: ['2,500 scheduled posts / month', '2,000 GB indexed asset tracking', '35 workspace seats'],
  },
};

export const INBOX_STATUS_META: Record<
  InboxPackageStatus,
  { label: string; cls: string }
> = {
  detected: {
    label: 'Detected',
    cls: 'text-slate-700 bg-slate-100 border border-slate-200',
  },
  processing: {
    label: 'Processing',
    cls: 'text-sky-800 bg-sky-50 border border-sky-200',
  },
  needs_review: {
    label: 'Needs Review',
    cls: 'text-amber-800 bg-amber-50 border border-amber-200',
  },
  ready: {
    label: 'Ready',
    cls: 'text-[#0F9D68] bg-[#E8F9F2] border border-[#16C784]/40',
  },
  approved: {
    label: 'Approved',
    cls: 'text-emerald-800 bg-emerald-50 border border-emerald-200',
  },
  scheduled: {
    label: 'Scheduled',
    cls: 'text-[#0A1128] bg-slate-100 border border-slate-300',
  },
  publishing: {
    label: 'Publishing',
    cls: 'text-amber-800 bg-amber-50 border border-amber-200',
  },
  published: {
    label: 'Published',
    cls: 'text-emerald-900 bg-emerald-100/70 border border-emerald-200',
  },
  rejected: {
    label: 'Rejected',
    cls: 'text-red-700 bg-red-50 border border-red-200',
  },
};

export function formatAssetCode(num: number, digits = 3): string {
  if (digits <= 0) return String(num);
  return String(num).padStart(digits, '0');
}

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildPackageKey(projectId: string, assetCode: string): string {
  return `${projectId}:${assetCode.toUpperCase()}`;
}

const TITLE_BANKS: Record<string, string[]> = {
  'proj-aestix': [
    'Desk lighting architecture for deep creative work',
    'Three color grading rules that elevate phone reels',
    'Building a minimal monitor workflow in 20 minutes',
    'Why acoustic balance changes video retention',
    'Clean frame composition using negative space',
    'Cable routing breakdown for studio desks',
    'Typography scale cheatsheet for short-form covers',
    'Shooting moody B-roll with one tungsten lamp',
    'My Sunday batch-filming timeline in 4 blocks',
    'Contrast ratios that make thumbnails stand out',
    'How I structure 45-second visual storytelling',
    'Inside my LUT organization system for agencies',
  ],
  'proj-showstopper': [
    'Why founders fail their first studio interview',
    'The 90-second hook breakdown from ep. 86',
    'How great producers guide quiet guests',
    'Micro-clips vs full episodes: real watch data',
    'Lighting two-camera conversations in tight rooms',
    'Audio compression settings every host needs',
    'Turning one podcast into 18 vertical cuts',
    'What actually drives YouTube Shorts replay rate',
    'Structuring show notes for search discovery',
    'Behind the edit: pacing high-tension stories',
  ],
  'proj-brandrise': [
    'Why brand grids fail after the first 9 posts',
    'Auditing visual consistency in 5 minutes',
    'Positioning frameworks for boutique agencies',
    'From raw footage to client-ready content kits',
    'How to price retainer publishing packages',
    'Writing captions that earn saves instead of likes',
    'Editorial typography pairings for B2B reels',
    'Building a repeatable creative brief template',
    'When to pause posting and audit your message',
    'Scaling content output without lowering craft',
  ],
  'proj-noor': [
    'Morning reflections on patience and clarity',
    'Quiet moments: lessons from classical architecture',
    'Consistency in small daily deeds',
    'Finding stillness in a hyper-connected week',
    'Stories of generosity and community stewardship',
    'Balancing ambition with gratitude',
  ],
};

export function createSeedProjects(): Project[] {
  return [
    {
      id: 'proj-aestix',
      workspaceId: DEFAULT_WORKSPACE_ID,
      name: 'Uzair Aestix',
      slug: 'uzair-aestix',
      description: 'Minimalist creator studio visuals, editing workflows, and design breakdowns.',
      platforms: ['instagram', 'tiktok'],
      totalSets: 548,
      publishedSets: 6,
      nextVideoNumber: 7,
      paddingDigits: 3,
      postingTimes: ['13:00', '17:30', '21:30'],
      active: true,
      driveFolder: '/RELAYRA/Uzair Aestix',
      driveSubfolders: { videos: 'Videos', covers: 'Covers', captions: 'Captions' },
      accentColor: '#16C784',
      thumbnail: ASSETS.thumbAestix,
      defaultCaptionFooter: '\n\n#creativestudio #minimalsetup #contentops',
      timezone: 'Asia/Karachi',
    },
    {
      id: 'proj-showstopper',
      workspaceId: DEFAULT_WORKSPACE_ID,
      name: 'Showstopper',
      slug: 'showstopper',
      description: 'Long-form interview clips and punchy founder highlights built for retention.',
      platforms: ['youtube'],
      totalSets: 94,
      publishedSets: 85,
      nextVideoNumber: 86,
      paddingDigits: 3,
      postingTimes: ['20:00', '01:00'],
      active: true,
      driveFolder: '/RELAYRA/Showstopper',
      driveSubfolders: { videos: 'Videos', covers: 'Covers', captions: 'Captions' },
      accentColor: '#2563EB',
      thumbnail: ASSETS.thumbShowstopper,
      defaultCaptionFooter: '\n\nFull episode linked on channel. #shorts #podcast',
      timezone: 'Asia/Karachi',
    },
    {
      id: 'proj-brandrise',
      workspaceId: DEFAULT_WORKSPACE_ID,
      name: 'BrandRise',
      slug: 'brandrise',
      description: 'Agency growth playbooks, visual identity teardowns, and retainer systems.',
      platforms: ['instagram', 'youtube'],
      totalSets: 200,
      publishedSets: 40,
      nextVideoNumber: 41,
      paddingDigits: 3,
      postingTimes: ['13:00', '20:30'],
      active: true,
      driveFolder: '/RELAYRA/BrandRise',
      driveSubfolders: { videos: 'Videos', covers: 'Covers', captions: 'Captions' },
      accentColor: '#7C3AED',
      thumbnail: ASSETS.thumbBrandrise,
      defaultCaptionFooter: '\n\nSave this framework for your next client launch. #brandstrategy',
      timezone: 'Asia/Karachi',
    },
    {
      id: 'proj-noor',
      workspaceId: DEFAULT_WORKSPACE_ID,
      name: 'Noor-e-Islam',
      slug: 'noor-e-islam',
      description: 'Dignified daily reflections and architectural storytelling for YouTube and Facebook.',
      platforms: ['youtube', 'facebook'],
      totalSets: 105,
      publishedSets: 32,
      nextVideoNumber: 33,
      paddingDigits: 3,
      postingTimes: ['07:30', '19:00'],
      active: false,
      driveFolder: '/RELAYRA/Noor-e-Islam',
      driveSubfolders: { videos: 'Videos', covers: 'Covers', captions: 'Captions' },
      accentColor: '#0EA5E9',
      thumbnail: ASSETS.thumbNoor,
      defaultCaptionFooter: '\n\nShare a quiet reminder today.',
      timezone: 'Asia/Karachi',
    },
    {
      id: 'proj-gta6',
      workspaceId: DEFAULT_WORKSPACE_ID,
      name: 'GTA 6',
      slug: 'gta-6',
      description: 'Template project — connect the Drive folder and update set counts before activating.',
      platforms: ['youtube'],
      totalSets: 30,
      publishedSets: 0,
      nextVideoNumber: 1,
      paddingDigits: 3,
      postingTimes: ['20:00'],
      active: false,
      driveFolder: '/RELAYRA/GTA 6',
      driveSubfolders: { videos: 'Videos', covers: 'Covers', captions: 'Captions' },
      accentColor: '#F59E0B',
      thumbnail: ASSETS.thumbShowstopper,
      defaultCaptionFooter: '\n\n#gta6',
      timezone: 'Asia/Karachi',
    },
  ];
}

export function generateQueueForNext14Days(
  projects: Project[],
  preservedPosts: QueuedPost[] = [],
  baseDate: Date = new Date()
): QueuedPost[] {
  const generated: QueuedPost[] = [];
  const startDay = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());

  const projectCounters = new Map<string, number>();
  projects.forEach((p) => projectCounters.set(p.id, p.nextVideoNumber));

  // Track existing (packageKey + platform) so we never create duplicates
  const seenKeys = new Set<string>(
    preservedPosts.map((p) => `${p.packageKey}::${p.platform}`)
  );

  for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
    const day = new Date(startDay);
    day.setDate(startDay.getDate() + dayOffset);
    const dateKey = formatDateKey(day);

    projects.forEach((project) => {
      if (!project.active || project.postingTimes.length === 0) return;
      const titles = TITLE_BANKS[project.id] || [
        `${project.name} scheduled release`,
        `${project.name} behind-the-scenes cut`,
        `${project.name} weekly spotlight`,
      ];

      project.postingTimes.forEach((timeSlot, slotIdx) => {
        if (!isValidTime(timeSlot)) return;
        const currentNum = projectCounters.get(project.id) ?? project.nextVideoNumber;
        if (currentNum > project.totalSets) return;

        const [hh, mm] = timeSlot.split(':').map(Number);
        const slotDate = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm);
        // Never queue a slot that is already in the past; the set stays next.
        if (slotDate.getTime() <= baseDate.getTime()) return;
        const assetCode = formatAssetCode(currentNum, project.paddingDigits);
        const packageKey = buildPackageKey(project.id, assetCode);
        const titleText = titles[(currentNum + slotIdx) % titles.length];

        // Create one independent queue entry per platform
        project.platforms.forEach((platform) => {
          const dedupeKey = `${packageKey}::${platform}`;
          if (seenKeys.has(dedupeKey)) return;
          seenKeys.add(dedupeKey);

          const status: QueuedPost['status'] = 'scheduled';
          const errorMessage: string | undefined = undefined;

          generated.push({
            id: `auto-${project.id}-${assetCode}-${platform}-${dateKey}-${slotIdx}`,
            packageKey,
            projectId: project.id,
            projectName: project.name,
            videoNumber: currentNum,
            assetCode,
            title: `${assetCode} — ${titleText}`,
            caption: `${titleText}.${project.defaultCaptionFooter}`,
            platform,
            platforms: [platform],
            scheduledFor: slotDate.toISOString(),
            dateKey,
            timeSlot,
            status,
            thumbnail: project.thumbnail,
            source: 'drive-auto',
            errorMessage,
          });
        });

        projectCounters.set(project.id, currentNum + 1);
      });
    });
  }

  return [...preservedPosts, ...generated].sort((a, b) =>
    a.scheduledFor.localeCompare(b.scheduledFor)
  );
}

export function createSeedDrafts(): DraftPost[] {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 2);
  return [
    {
      id: 'draft-1',
      projectId: 'proj-brandrise',
      projectName: 'BrandRise',
      title: 'Q1 retainer pitch deck walkthrough',
      caption: 'Three slides we stopped sending to prospective agency clients—and what replaced them.',
      platforms: ['instagram', 'youtube'],
      date: formatDateKey(tomorrow),
      time: '18:00',
      thumbnail: ASSETS.thumbBrandrise,
      updatedAt: 'Saved 2 hours ago',
    },
  ];
}

export function createSeedFolders(): DriveFolderMonitor[] {
  return [
    {
      id: 'fld-aestix',
      projectId: 'proj-aestix',
      projectName: 'Uzair Aestix',
      path: '/RELAYRA/Uzair Aestix',
      subfolders: { videos: 548, covers: 546, captions: 548 },
      lastSyncedAt: '2 mins ago',
      status: 'attention',
    },
    {
      id: 'fld-showstopper',
      projectId: 'proj-showstopper',
      projectName: 'Showstopper',
      path: '/RELAYRA/Showstopper',
      subfolders: { videos: 94, covers: 94, captions: 93 },
      lastSyncedAt: '4 mins ago',
      status: 'attention',
    },
    {
      id: 'fld-brandrise',
      projectId: 'proj-brandrise',
      projectName: 'BrandRise',
      path: '/RELAYRA/BrandRise',
      subfolders: { videos: 200, covers: 200, captions: 200 },
      lastSyncedAt: '6 mins ago',
      status: 'synced',
    },
    {
      id: 'fld-noor',
      projectId: 'proj-noor',
      projectName: 'Noor-e-Islam',
      path: '/RELAYRA/Noor-e-Islam',
      subfolders: { videos: 105, covers: 105, captions: 105 },
      lastSyncedAt: 'Paused',
      status: 'synced',
    },
  ];
}

export function createSeedDetections(): DriveDetection[] {
  return [
    {
      id: 'det-1',
      projectId: 'proj-aestix',
      projectName: 'Uzair Aestix',
      assetCode: '061',
      timestamp: '10:42 AM',
      fileName: 'Videos/061.mp4',
      fileType: 'video',
      action: 'Matched with Covers/061.jpg & Captions/061.txt',
    },
    {
      id: 'det-2',
      projectId: 'proj-showstopper',
      projectName: 'Showstopper',
      assetCode: '093',
      timestamp: '10:18 AM',
      fileName: 'Covers/093.jpg',
      fileType: 'cover',
      action: 'Waiting for Captions/093.txt before scheduling',
    },
    {
      id: 'det-3',
      projectId: 'proj-brandrise',
      projectName: 'BrandRise',
      assetCode: '091',
      timestamp: '09:55 AM',
      fileName: 'Captions/091.txt',
      fileType: 'caption',
      action: 'Package complete — marked Ready for approval',
    },
    {
      id: 'det-4',
      projectId: 'proj-aestix',
      projectName: 'Uzair Aestix',
      assetCode: '062',
      timestamp: '09:12 AM',
      fileName: 'Videos/062.mp4',
      fileType: 'video',
      action: 'Missing Covers/062.jpg — flagged Needs Review',
    },
    {
      id: 'det-5',
      projectId: 'proj-noor',
      projectName: 'Noor-e-Islam',
      assetCode: '034',
      timestamp: 'Yesterday, 6:30 PM',
      fileName: 'Videos/034.mp4',
      fileType: 'video',
      action: 'Detected in paused project folder',
    },
  ];
}

export function createSeedInbox(): SmartInboxPackage[] {
  return [
    {
      id: 'pkg-1',
      packageKey: buildPackageKey('proj-aestix', '061'),
      projectId: 'proj-aestix',
      projectName: 'Uzair Aestix',
      assetCode: '061',
      thumbnail: ASSETS.thumbAestix,
      title: 'Minimal monitor workflow in 20 minutes',
      captionPreview: 'The fastest way to clean up your edit desk without spending a fortune on new gear.',
      hasVideo: true,
      hasCover: true,
      hasCaption: true,
      videoFile: 'Videos/061.mp4',
      coverFile: 'Covers/061.jpg',
      captionFile: 'Captions/061.txt',
      detectedAt: 'Today, 10:42 AM',
      status: 'ready',
      approved: false,
    },
    {
      id: 'pkg-2',
      packageKey: buildPackageKey('proj-brandrise', '091'),
      projectId: 'proj-brandrise',
      projectName: 'BrandRise',
      assetCode: '091',
      thumbnail: ASSETS.thumbBrandrise,
      title: 'Pricing retainer publishing packages',
      captionPreview: 'Stop billing by single videos. Here is how agencies structure recurring output tiers.',
      hasVideo: true,
      hasCover: true,
      hasCaption: true,
      videoFile: 'Videos/091.mp4',
      coverFile: 'Covers/091.jpg',
      captionFile: 'Captions/091.txt',
      detectedAt: 'Today, 09:55 AM',
      status: 'ready',
      approved: false,
    },
    {
      id: 'pkg-3',
      packageKey: buildPackageKey('proj-showstopper', '092'),
      projectId: 'proj-showstopper',
      projectName: 'Showstopper',
      assetCode: '092',
      thumbnail: ASSETS.thumbShowstopper,
      title: 'How great producers guide quiet guests',
      captionPreview: 'Silence creates tension on camera. Three cues we give every host before rolling.',
      hasVideo: true,
      hasCover: true,
      hasCaption: true,
      videoFile: 'Videos/092.mp4',
      coverFile: 'Covers/092.jpg',
      captionFile: 'Captions/092.txt',
      detectedAt: 'Yesterday, 7:15 PM',
      status: 'processing',
      approved: false,
    },
    {
      id: 'pkg-4',
      packageKey: buildPackageKey('proj-noor', '034'),
      projectId: 'proj-noor',
      projectName: 'Noor-e-Islam',
      assetCode: '034',
      thumbnail: ASSETS.thumbNoor,
      title: 'Morning reflections on patience and clarity',
      captionPreview: 'Short architectural meditation reminding us to slow down and keep steady daily habits.',
      hasVideo: true,
      hasCover: true,
      hasCaption: true,
      videoFile: 'Videos/034.mp4',
      coverFile: 'Covers/034.jpg',
      captionFile: 'Captions/034.txt',
      detectedAt: 'Today, 08:10 AM',
      status: 'detected',
      approved: false,
    },
    {
      id: 'pkg-5',
      packageKey: buildPackageKey('proj-aestix', '062'),
      projectId: 'proj-aestix',
      projectName: 'Uzair Aestix',
      assetCode: '062',
      thumbnail: ASSETS.thumbAestix,
      title: 'Tungsten lamp contrast test',
      captionPreview: 'One key light, zero clutter. How shadow falloff shapes viewer focus on reels.',
      hasVideo: true,
      hasCover: false,
      hasCaption: true,
      videoFile: 'Videos/062.mp4',
      captionFile: 'Captions/062.txt',
      detectedAt: 'Today, 09:12 AM',
      status: 'needs_review',
      approved: false,
    },
    {
      id: 'pkg-6',
      packageKey: buildPackageKey('proj-showstopper', '093'),
      projectId: 'proj-showstopper',
      projectName: 'Showstopper',
      assetCode: '093',
      thumbnail: ASSETS.thumbShowstopper,
      title: 'Two-camera lighting breakdown',
      captionPreview: '',
      hasVideo: true,
      hasCover: true,
      hasCaption: false,
      videoFile: 'Videos/093.mp4',
      coverFile: 'Covers/093.jpg',
      detectedAt: 'Today, 10:18 AM',
      status: 'needs_review',
      approved: false,
    },
    {
      id: 'pkg-7',
      packageKey: buildPackageKey('proj-aestix', '063'),
      projectId: 'proj-aestix',
      projectName: 'Uzair Aestix',
      assetCode: '063',
      thumbnail: ASSETS.thumbAestix,
      title: 'LUT folder taxonomy v2',
      captionPreview: 'A simple naming pattern for keeping client color grades searchable across drives.',
      hasVideo: false,
      hasCover: false,
      hasCaption: true,
      captionFile: 'Captions/063.txt',
      detectedAt: 'Yesterday, 4:08 PM',
      status: 'needs_review',
      approved: false,
    },
  ];
}

export function createSeedTeam(): TeamMember[] {
  return [
    {
      id: 'mem-1',
      name: 'Uzair Ahmad',
      email: 'uzair@relayra.studio',
      role: 'Owner',
      avatar: ASSETS.avatarUzair,
      initials: 'UA',
      projectsAccess: ['All projects'],
      lastActive: 'Active now',
      status: 'active',
    },
    {
      id: 'mem-2',
      name: 'Khalid',
      email: 'khalid@relayra.studio',
      role: 'Admin',
      initials: 'KH',
      projectsAccess: ['Uzair Aestix', 'BrandRise', 'Showstopper'],
      lastActive: '18 mins ago',
      status: 'active',
    },
    {
      id: 'mem-3',
      name: 'Ali Hasnain',
      email: 'ali.hasnain@relayra.studio',
      role: 'Manager',
      initials: 'AH',
      projectsAccess: ['Showstopper', 'BrandRise'],
      lastActive: '1 hour ago',
      status: 'active',
    },
  ];
}

export function createSeedIntegrations(): IntegrationItem[] {
  return [
    {
      id: 'youtube',
      name: 'YouTube',
      category: 'Video Channel',
      description: 'Publish Shorts and long-form videos with automated thumbnails, titles, and schedule slots.',
      status: 'setup_pending',
      statusLabel: 'Setup pending',
      note: 'Connect your Google account to link a YouTube channel for uploads.',
      connected: false,
      accountHandle: 'Not connected',
      lastSynced: 'Not synced yet',
      linkedProjects: 0,
      permissions: ['Upload videos', 'Manage playlists', 'Read channel analytics'],
    },
    {
      id: 'instagram',
      name: 'Instagram',
      category: 'Reels & Feed',
      description: 'Auto-publish Reels with custom cover frames, captions, and first-comment scheduling.',
      status: 'setup_pending',
      statusLabel: 'Setup pending',
      note: 'Link an Instagram Business or Creator account to a Facebook Page, then connect Meta.',
      connected: false,
      accountHandle: 'Not connected',
      lastSynced: 'Not synced yet',
      linkedProjects: 0,
      permissions: ['Publish Reels', 'Set custom covers', 'Read insights'],
    },
    {
      id: 'facebook',
      name: 'Facebook',
      category: 'Pages & Reels',
      description: 'Deliver video releases and community reflections directly to connected Facebook Pages.',
      status: 'setup_pending',
      statusLabel: 'Setup pending',
      note: 'Connect Meta to choose the Facebook Pages RELAYRA may publish to.',
      connected: false,
      accountHandle: 'Not connected',
      lastSynced: 'Not synced yet',
      linkedProjects: 0,
      permissions: ['Publish page videos', 'Read page engagement'],
    },
    {
      id: 'tiktok',
      name: 'TikTok',
      category: 'Short-Form Video',
      description: 'Push vertical content packages with caption checks and optimal regional posting slots.',
      status: 'approval_pending',
      statusLabel: 'Approval Pending — phase 2',
      note: 'Public TikTok posting requires Content Posting API approval; until then posts stay private.',
      connected: false,
      accountHandle: 'Not connected',
      lastSynced: 'Approval pending',
      linkedProjects: 0,
      permissions: ['Direct post videos (pending approval)', 'Read performance stats'],
    },
    {
      id: 'google-drive',
      name: 'Google Drive',
      category: 'Asset Source',
      description: 'Watch structured Videos/, Covers/, and Captions/ folders and match numbered content sets automatically.',
      status: 'setup_pending',
      statusLabel: 'Setup pending',
      note: 'Connect Google Drive to scan Videos/, Covers/, and Captions/ folders.',
      connected: false,
      accountHandle: 'Not connected',
      lastSynced: 'Not synced yet',
      linkedProjects: 0,
      permissions: ['Read monitored folders', 'Detect new asset numbers', 'Verify file integrity'],
    },
  ];
}

export function createSeedActivities(): ActivityEvent[] {
  return [
    {
      id: 'act-1',
      actor: 'Drive Watcher',
      action: 'matched package',
      target: 'Uzair Aestix · #061',
      timestamp: '12m ago',
      type: 'drive',
    },
    {
      id: 'act-2',
      actor: 'Uzair Ahmad',
      action: 'published',
      target: 'Showstopper · #085 on YouTube',
      timestamp: '1h ago',
      type: 'publish',
    },
    {
      id: 'act-3',
      actor: 'Drive Watcher',
      action: 'flagged missing cover for',
      target: 'Uzair Aestix · #062',
      timestamp: '3h ago',
      type: 'drive',
    },
    {
      id: 'act-4',
      actor: 'Uzair Ahmad',
      action: 'added',
      target: 'Ali Hasnain as Manager',
      timestamp: 'Yesterday',
      type: 'team',
    },
  ];
}

export function createSeedWorkspaces(): Workspace[] {
  return [
    {
      id: DEFAULT_WORKSPACE_ID,
      name: 'Relayra Creative Ops',
      createdAt: '2026-12-01',
    },
  ];
}

export function createSeedAutomationRules(): AutomationRule[] {
  return [
    {
      id: 'rule-new-video',
      title: 'New video → create package',
      trigger: 'New video file detected in Drive Videos/ folder',
      action: 'Auto-create Smart Content Inbox package',
      description: 'Matches matching cover (.jpg) and caption (.txt) by numeric asset code.',
      enabled: true,
    },
    {
      id: 'rule-missing-cover',
      title: 'Missing cover → needs review',
      trigger: 'Package detected without Cover or Caption',
      action: 'Flag Needs Attention and hold from queue',
      description: 'Prevents incomplete content sets from being scheduled or published.',
      enabled: true,
    },
    {
      id: 'rule-approved-schedule',
      title: 'Approved → schedule queue entries',
      trigger: 'Package approved inside Smart Content Inbox',
      action: 'Generate one independent queue item per platform',
      description: 'Populates Queue and Calendar automatically while preventing duplicates.',
      enabled: true,
    },
    {
      id: 'rule-failed-retry',
      title: 'Failed → retry + notify',
      trigger: 'Platform upload returns a timeout or error',
      action: 'Flag for retry and add unread notification alert',
      description: 'Keeps failed items visible in Publishing Queue with one-click retry.',
      enabled: true,
    },
    {
      id: 'rule-disconnect-pause',
      title: 'Account disconnect → pause projects',
      trigger: 'Connected platform or Drive account disconnects',
      action: 'Pause automated publishing and alert team',
      description: 'Stops active schedules tied to that platform until setup is completed.',
      enabled: true,
    },
  ];
}

export function createSeedNotifications(): NotificationItem[] {
  return [
    {
      id: 'notif-1',
      title: 'Package #061 ready to approve',
      detail: 'Uzair Aestix matched video, cover, and caption files.',
      timestamp: '12m ago',
      read: false,
      type: 'success',
    },
    {
      id: 'notif-2',
      title: 'Missing cover on #062',
      detail: 'Uzair Aestix · #062 is missing Covers/062.jpg and flagged Needs Review.',
      timestamp: '3h ago',
      read: false,
      type: 'warning',
    },
    {
      id: 'notif-3',
      title: 'Published Showstopper · #085',
      detail: 'Successfully marked published on YouTube.',
      timestamp: '1h ago',
      read: false,
      type: 'info',
    },
    {
      id: 'notif-4',
      title: 'Team member added',
      detail: 'Ali Hasnain joined as Manager with Showstopper & BrandRise access.',
      timestamp: 'Yesterday',
      read: true,
      type: 'info',
    },
  ];
}

/** Explicit demo workspace (seed data). Only loaded via ?demo=1 / "View demo". */
export function createInitialState(): RelayraState {
  const projects = createSeedProjects();
  return {
    user: {
      name: 'Uzair Ahmad',
      email: 'uzair@relayra.studio',
      role: 'Owner',
      avatar: ASSETS.avatarUzair,
      workspaceName: 'Relayra Creative Ops',
      timezone: 'Asia/Karachi',
      isAuthenticated: true,
    },
    workspaces: createSeedWorkspaces(),
    activeWorkspaceId: DEFAULT_WORKSPACE_ID,
    projects,
    posts: generateQueueForNext14Days(projects),
    drafts: createSeedDrafts(),
    folders: createSeedFolders(),
    detections: createSeedDetections(),
    inbox: createSeedInbox(),
    team: createSeedTeam(),
    integrations: createSeedIntegrations(),
    activities: createSeedActivities(),
    automation: {
      connectedEmail: 'uzair.ops@gmail.com',
      autoDetect: true,
      requireApproval: true,
      autoAssignSlots: true,
      notifyMissingAssets: true,
      pollingIntervalMinutes: 5,
    },
    automationRules: createSeedAutomationRules(),
    notifications: {
      missingAssets: true,
      failedPublishes: true,
      weeklyDigest: false,
      inboxApprovals: true,
    },
    notificationItems: createSeedNotifications(),
    billing: {
      plan: 'Free',
      renewalDate: '',
      postsLimit: PLAN_LIMITS.Free.postsLimit,
      storageLimitGb: PLAN_LIMITS.Free.storageLimitGb,
      teamLimit: PLAN_LIMITS.Free.teamLimit,
    },
    onboardingCompleted: true,
    isDemo: true,
    lastUpdated: new Date().toISOString(),
  };
}

function initialsOf(name: string): string {
  return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) || 'RL';
}

/**
 * Fresh account state: empty workspace, no seed projects/posts/team/inbox.
 * Every new signup starts here (owner gets createOwnerTemplateState instead).
 */
export function createEmptyState(name = '', email = ''): RelayraState {
  const workspaceName = name ? `${name.split(' ')[0]}'s Workspace` : 'My Workspace';
  return {
    user: {
      name,
      email,
      role: 'Owner',
      avatar: '',
      workspaceName,
      timezone: 'Asia/Karachi',
      isAuthenticated: Boolean(email),
    },
    workspaces: [{ id: DEFAULT_WORKSPACE_ID, name: workspaceName, createdAt: formatDateKey(new Date()) }],
    activeWorkspaceId: DEFAULT_WORKSPACE_ID,
    projects: [],
    posts: [],
    drafts: [],
    folders: [],
    detections: [],
    inbox: [],
    team: email
      ? [{
          id: 'mem-owner',
          name,
          email,
          role: 'Owner' as const,
          initials: initialsOf(name),
          projectsAccess: ['All projects'],
          lastActive: 'Active now',
          status: 'active' as const,
        }]
      : [],
    integrations: createSeedIntegrations(),
    activities: [],
    automation: {
      connectedEmail: '',
      autoDetect: true,
      requireApproval: true,
      autoAssignSlots: true,
      notifyMissingAssets: true,
      pollingIntervalMinutes: 5,
    },
    automationRules: createSeedAutomationRules(),
    notifications: { missingAssets: true, failedPublishes: true, weeklyDigest: false, inboxApprovals: true },
    notificationItems: [],
    billing: {
      plan: 'Free',
      renewalDate: '',
      postsLimit: PLAN_LIMITS.Free.postsLimit,
      storageLimitGb: PLAN_LIMITS.Free.storageLimitGb,
      teamLimit: PLAN_LIMITS.Free.teamLimit,
    },
    onboardingCompleted: false,
    isDemo: false,
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * Owner template workspace: the real projects (Showstopper, GTA 6, Uzair
 * Aestix, BrandRise, Noor-e-Islam) as editable templates. No fake inbox,
 * drafts, team, notifications, or activity history.
 */
export function createOwnerTemplateState(name: string, email: string): RelayraState {
  const base = createEmptyState(name, email);
  const projects = createSeedProjects();
  return {
    ...base,
    user: { ...base.user, workspaceName: 'Relayra Creative Ops' },
    workspaces: createSeedWorkspaces(),
    projects,
    posts: generateQueueForNext14Days(projects),
    folders: projects.map((proj) => ({
      id: `fld-${proj.id}`,
      projectId: proj.id,
      projectName: proj.name,
      path: proj.driveFolder,
      subfolders: { videos: 0, covers: 0, captions: 0 },
      lastSyncedAt: 'Not synced yet',
      status: 'attention' as const,
    })),
    onboardingCompleted: false,
  };
}

export const PUBLISHING_OVERVIEW_DATA = [
  { day: 'Dec 16', scheduled: 6, published: 6 },
  { day: 'Dec 18', scheduled: 7, published: 7 },
  { day: 'Dec 20', scheduled: 5, published: 5 },
  { day: 'Dec 22', scheduled: 8, published: 7 },
  { day: 'Dec 24', scheduled: 7, published: 7 },
  { day: 'Dec 26', scheduled: 9, published: 8 },
  { day: 'Dec 28', scheduled: 8, published: 8 },
];

export const ANALYTICS_SERIES = [
  { date: 'Dec 01', views: 48200, engagement: 3420, subscribers: 420 },
  { date: 'Dec 05', views: 61500, engagement: 4680, subscribers: 610 },
  { date: 'Dec 09', views: 54900, engagement: 4120, subscribers: 530 },
  { date: 'Dec 13', views: 78300, engagement: 6150, subscribers: 890 },
  { date: 'Dec 17', views: 89400, engagement: 7240, subscribers: 1040 },
  { date: 'Dec 21', views: 102100, engagement: 8410, subscribers: 1290 },
  { date: 'Dec 25', views: 94800, engagement: 7880, subscribers: 1120 },
  { date: 'Dec 29', views: 124600, engagement: 10320, subscribers: 1580 },
];

export const PLATFORM_PERFORMANCE = [
  { platform: 'YouTube', views: 312400, share: 48, delta: '+24.6%', color: '#EF4444' },
  { platform: 'Instagram', views: 198200, share: 30, delta: '+18.2%', color: '#D946EF' },
  { platform: 'TikTok', views: 118500, share: 18, delta: '+31.9%', color: '#0A1128' },
  { platform: 'Facebook', views: 24700, share: 4, delta: '+6.1%', color: '#2563EB' },
];
