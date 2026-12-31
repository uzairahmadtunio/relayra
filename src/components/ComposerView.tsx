import React, { useRef, useState } from 'react';
import {
  Calendar,
  Check,
  FileEdit,
  FileVideo,
  Save,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import { MediaThumbnail } from './UiPrimitives';
import { formatDateKey, isValidTime } from '../store/seedData';
import type { BrandVoice, CaptionSignature, ContentIdea, ContentLabel, DraftPost, HashtagGroup, Platform, Project } from '../types';

const PLATFORMS: Platform[] = ['youtube', 'instagram', 'facebook', 'tiktok'];
const MAX_CHARS = 2200;
const PLATFORM_LIMITS: Record<Platform, number> = { youtube: 5000, instagram: 2200, facebook: 5000, tiktok: 2200 };

export function ComposerView({
  projects,
  drafts,
  initialDate,
  onSchedulePost,
  onSaveDraft,
  onDeleteDraft,
  onGoToQueue,
  onGoToCalendar,
  signatures = [], hashtagGroups = [], labels = [], brandVoices = [], defaultPostingTimes = [], initialIdea,
  onSaveSignature, onDeleteSignature, onSaveHashtagGroup, onDeleteHashtagGroup, onSaveLabel, onDeleteLabel,
}: {
  projects: Project[];
  drafts: DraftPost[];
  initialDate?: string;
  onSchedulePost: (payload: {
    projectId: string;
    title: string;
    caption: string;
    platforms: Platform[];
    date: string;
    time: string;
    thumbnail?: string;
    fromDraftId?: string;
    labels?: string[]; firstComment?: string; recurrence?: {frequency:'daily'|'weekly';occurrences:number};
    platformCaptions?: Partial<Record<Platform,string>>;
  }) => void;
  onSaveDraft: (payload: {
    id?: string;
    projectId: string;
    title: string;
    caption: string;
    platforms: Platform[];
    date: string;
    time: string;
    thumbnail?: string;
    labels?: string[]; firstComment?: string; platformCaptions?: Partial<Record<Platform,string>>;
  }) => void;
  onDeleteDraft: (id: string) => void;
  onGoToQueue: () => void;
  onGoToCalendar: () => void;
  signatures?: CaptionSignature[]; hashtagGroups?: HashtagGroup[]; labels?: ContentLabel[]; brandVoices?: BrandVoice[];
  defaultPostingTimes?: string[]; initialIdea?: ContentIdea | null;
  onSaveSignature?: (n:string,t:string)=>void; onDeleteSignature?: (id:string)=>void;
  onSaveHashtagGroup?: (n:string,t:string)=>void; onDeleteHashtagGroup?: (id:string)=>void;
  onSaveLabel?: (n:string,c:string)=>void; onDeleteLabel?: (id:string)=>void;
}) {
  const defaultProject = projects[0];
  const [editingDraftId, setEditingDraftId] = useState<string | undefined>(undefined);
  const [projectId, setProjectId] = useState(initialIdea?.projectId && projects.some(p=>p.id===initialIdea.projectId) ? initialIdea.projectId : defaultProject?.id ?? '');
  const [title, setTitle] = useState(initialIdea?.title ?? '');
  const [platformCaptions,setPlatformCaptions]=useState<Partial<Record<Platform,string>>>({});
  const [previewTab,setPreviewTab]=useState<Platform>('instagram');
  const [caption, setCaption] = useState(initialIdea ? [initialIdea.notes, initialIdea.labels.map(l=>'#'+l.replace(/\s+/g,'')).join(' ')].filter(Boolean).join('\n\n') : '');
  const [firstComment,setFirstComment]=useState(''); const [selectedLabels,setSelectedLabels]=useState<string[]>(initialIdea?.labels??[]);
  const [recurring,setRecurring]=useState(false); const [frequency,setFrequency]=useState<'daily'|'weekly'>('weekly'); const [occurrences,setOccurrences]=useState(4);
  const [newSig,setNewSig]=useState({name:'',text:''}); const [newHash,setNewHash]=useState({name:'',text:''}); const [newLabel,setNewLabel]=useState('');
  const [selectedPlatforms, setSelectedPlatforms] = useState<Platform[]>(
    defaultProject?.platforms ?? ['instagram', 'youtube']
  );
  const [date, setDate] = useState(() => {
    if (initialDate) return initialDate;
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return formatDateKey(d);
  });
  const [time, setTime] = useState(defaultPostingTimes[0] ?? '17:30');
  const [mediaFileName, setMediaFileName] = useState<string | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [captionError, setCaptionError] = useState('');
  const [platformError, setPlatformError] = useState('');
  const [mediaError, setMediaError] = useState('');
  const [scheduleError, setScheduleError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const activeProject = projects.find((p) => p.id === projectId) ?? projects[0];

  const handleProjectChange = (nextId: string) => {
    setScheduleError('');
    setProjectId(nextId);
    const p = projects.find((item) => item.id === nextId);
    if (p) setSelectedPlatforms(p.platforms);
  };

  const togglePlatform = (pl: Platform) => {
    setPlatformError('');
    setSelectedPlatforms((prev) =>
      prev.includes(pl) ? prev.filter((i) => i !== pl) : [...prev, pl]
    );
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setMediaError('');
    setMediaFileName(`${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB)`);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => setMediaPreview(String(reader.result));
      reader.readAsDataURL(file);
    } else {
      setMediaPreview(activeProject?.thumbnail ?? null);
    }
  };

  const resetForm = () => {
    setEditingDraftId(undefined);
    setTitle('');
    setCaption(''); setPlatformCaptions({});
    setMediaFileName(null);
    setMediaPreview(null);
    setCaptionError('');
    setPlatformError('');
    setMediaError('');
    setScheduleError('');
  };

  const validateForSchedule = () => {
    let ok = true;
    if (!caption.trim()) {
      setCaptionError('Caption is required before scheduling a post.');
      ok = false;
    } else {
      setCaptionError('');
    }
    if (selectedPlatforms.length === 0) {
      setPlatformError('Select at least one platform to publish to.');
      ok = false;
    } else {
      setPlatformError('');
    }
    // Media is required to schedule (a loaded draft's saved cover counts).
    if (!mediaFileName && !(editingDraftId && mediaPreview)) {
      setMediaError('Attach a video or cover file before scheduling.');
      ok = false;
    } else {
      setMediaError('');
    }
    if (!activeProject) {
      setScheduleError('Select a project before scheduling.');
      ok = false;
    } else if (!activeProject.active) {
      setScheduleError(`"${activeProject.name}" is paused. Resume the project before scheduling.`);
      ok = false;
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isValidTime(time)) {
      setScheduleError('Choose a valid date and a 24-hour time (00:00–23:59).');
      ok = false;
    } else {
      const [yy, mo, dd] = date.split('-').map(Number);
      const [hh, mm] = time.split(':').map(Number);
      const when = new Date(yy, mo - 1, dd, hh, mm);
      if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
        setScheduleError('Choose a future date and time. Past slots cannot be scheduled.');
        ok = false;
      } else {
        setScheduleError('');
      }
    }
    return ok;
  };

  const handleSchedule = () => {
    if (!validateForSchedule()) return;
    onSchedulePost({
      projectId: activeProject.id,
      title: title.trim() || caption.trim().slice(0, 48),
      caption: caption.trim(),
      platforms: selectedPlatforms,
      date,
      time,
      thumbnail: mediaPreview ?? activeProject.thumbnail,
      fromDraftId: editingDraftId,
      labels: selectedLabels, firstComment, platformCaptions,
      recurrence: recurring ? {frequency, occurrences} : undefined,
    });
    resetForm();
  };

  const handleSaveDraft = () => {
    if (time && !isValidTime(time)) {
      setScheduleError('Choose a valid 24-hour time (00:00–23:59).');
      return;
    }
    setScheduleError('');
    if (!caption.trim() && !title.trim()) {
      setCaptionError('Add a caption or title to save a draft.');
      return;
    }
    setCaptionError('');
    onSaveDraft({
      id: editingDraftId,
      projectId: activeProject.id,
      title: title.trim() || caption.trim().slice(0, 40),
      caption: caption.trim(),
      platforms: selectedPlatforms.length > 0 ? selectedPlatforms : activeProject.platforms,
      date,
      time,
      thumbnail: mediaPreview ?? activeProject.thumbnail,
      labels: selectedLabels, firstComment, platformCaptions,
    });
    resetForm();
  };

  const loadDraft = (draft: DraftPost) => {
    setEditingDraftId(draft.id);
    setProjectId(draft.projectId);
    setTitle(draft.title);
    setCaption(draft.caption);
    setSelectedPlatforms(draft.platforms);
    setDate(draft.date);
    setTime(draft.time);
    setMediaPreview(draft.thumbnail);
    setSelectedLabels(draft.labels??[]); setFirstComment(draft.firstComment??''); setPlatformCaptions(draft.platformCaptions??{});
    setCaptionError('');
    setPlatformError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const previewThumb = mediaPreview ?? activeProject?.thumbnail;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101828]">
            Content Composer
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Create and schedule amazing content — queue and calendar update together.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button type="button" onClick={onGoToCalendar}
            className="px-3.5 py-2 rounded-xl border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#101828] min-h-[40px]">
            Calendar
          </button>
          <button type="button" onClick={onGoToQueue}
            className="px-3.5 py-2 rounded-xl border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#101828] min-h-[40px]">
            Publishing Queue
          </button>
          <button type="button" onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#101828] min-h-[40px]">
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button type="button" onClick={handleSchedule}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16C784] hover:bg-[#12B074] text-[#101828] text-xs font-bold min-h-[40px] shadow-sm">
            <Send className="w-3.5 h-3.5" /> Schedule Post
          </button>
        </div>
      </div>

      {editingDraftId && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#E8F9F2] border border-[#16C784]/30 px-4 py-2.5 text-xs text-[#101828]">
          <span className="font-semibold">Editing saved draft</span>
          <button type="button" onClick={resetForm} className="font-semibold underline underline-offset-2">
            Start fresh
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: media + preview */}
        <div className="lg:col-span-6 space-y-6 min-w-0">
          <div className="card-surface p-5 sm:p-6 space-y-5">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-[#101828] mb-1.5">Project workspace</label>
                <select value={projectId} onChange={(e) => handleProjectChange(e.target.value)}
                  className="w-full rounded-xl border border-[#E6EBF1] bg-white px-3.5 py-2.5 text-sm text-[#101828] min-h-[44px]">
                  {projects.map((proj) => (
                    <option key={proj.id} value={proj.id}>
                      {proj.name}{proj.active ? '' : ' (paused)'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-[#101828] mb-1.5">Post title (optional)</label>
                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Launch teaser reel"
                  className="w-full rounded-xl border border-[#E6EBF1] px-3.5 py-2.5 text-sm text-[#101828] min-h-[44px]" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101828] mb-1.5">
                Media asset (Video or Cover) <span className="text-red-500">*</span>
              </label>
              <div
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files?.[0]); }}
                onClick={() => fileRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed p-7 text-center cursor-pointer transition-colors ${
                  dragging ? 'border-[#16C784] bg-[#E8F9F2]' : 'border-slate-300 bg-[#F8FAFC] hover:border-[#16C784]'
                }`}
              >
                <input ref={fileRef} type="file" accept="video/*,image/*" className="hidden"
                  onChange={(e) => handleFile(e.target.files?.[0])} />
                {mediaFileName ? (
                  <div className="flex items-center justify-center gap-3 min-w-0">
                    <FileVideo className="w-5 h-5 text-[#16C784] shrink-0" />
                    <span className="text-sm font-medium text-[#101828] break-words">{mediaFileName}</span>
                    <button type="button"
                      onClick={(e) => { e.stopPropagation(); setMediaFileName(null); setMediaPreview(null); }}
                      aria-label="Remove attached file" className="p-1 text-slate-400 hover:text-red-600 shrink-0">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Upload className="w-6 h-6 text-[#64748B] mx-auto" />
                    <p className="text-sm font-semibold text-[#101828]">Drag and drop MP4, MOV, or JPG here</p>
                    <p className="text-xs text-[#64748B]">Or click to browse local media files</p>
                  </div>
                )}
              </div>
              {mediaError && (
                <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">{mediaError}</p>
              )}
            </div>
          </div>

          {/* Release preview */}
          <div className="card-surface overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-[#E6EBF1] flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#101828]">Release Preview</h2>
              <div className="flex flex-wrap gap-1" role="tablist" aria-label="Platform preview">
                {(selectedPlatforms.length?selectedPlatforms:PLATFORMS).map(pl=>(
                  <button key={pl} type="button" role="tab" aria-selected={previewTab===pl} onClick={()=>setPreviewTab(pl)}
                    className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold border min-h-[32px] ${previewTab===pl?'bg-[#101828] text-white border-[#101828]':'border-[#E6EBF1] text-[#64748B]'}`}>
                    {PLATFORM_META[pl].label}{platformCaptions[pl]?.trim()?' •':''}
                  </button>))}
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B] font-mono tabular-nums">
                <Calendar className="w-3.5 h-3.5" /> {date} · {time}
              </span>
            </div>
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#101828] text-[#16C784] text-xs font-bold flex items-center justify-center shrink-0">
                  {(activeProject?.name ?? 'RL').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#101828] break-words">{activeProject?.name}</p>
                  <p className="text-xs text-[#64748B] break-words">
                    {selectedPlatforms.length > 0
                      ? selectedPlatforms.map((pl) => PLATFORM_META[pl].label).join(' · ')
                      : 'No platforms selected'}
                  </p>
                </div>
              </div>
              <div className="aspect-video rounded-2xl overflow-hidden bg-slate-900">
                {previewThumb && (
                  <img src={previewThumb} alt="Post preview cover" referrerPolicy="no-referrer"
                    className="w-full h-full object-cover" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#101828] break-words">
                  {title.trim() || 'Your post headline will appear here'}
                </p>
                <p className="mt-1.5 text-xs text-[#475569] whitespace-pre-wrap leading-relaxed break-words">
                  {(platformCaptions[previewTab]?.trim() || caption.trim()) || 'Start typing a caption to preview how your copy reads below the cover frame.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right: platforms + caption + schedule */}
        <div className="lg:col-span-6 space-y-6 min-w-0">
          <div className="card-surface p-5 sm:p-6 space-y-6">
            <div>
              <label className="block text-xs font-semibold text-[#101828] mb-2">
                Platforms <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {PLATFORMS.map((pl) => {
                  const checked = selectedPlatforms.includes(pl);
                  return (
                    <button key={pl} type="button" role="checkbox" aria-checked={checked}
                      onClick={() => togglePlatform(pl)}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors min-h-[44px] ${
                        checked
                          ? 'border-[#16C784] bg-[#E8F9F2] text-[#101828]'
                          : platformError
                          ? 'border-red-300 bg-white text-[#64748B]'
                          : 'border-[#E6EBF1] bg-white text-[#64748B] hover:border-slate-300'
                      }`}>
                      <span className="flex items-center gap-1.5 min-w-0">
                        <PlatformIcon platform={pl} className={`w-3.5 h-3.5 shrink-0 ${PLATFORM_META[pl].iconColor}`} />
                        {PLATFORM_META[pl].label}
                      </span>
                      {checked && <Check className="w-3.5 h-3.5 text-[#0F9D68] shrink-0" />}
                    </button>
                  );
                })}
              </div>
              {platformError && (
                <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">{platformError}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-3 mb-1.5">
                <label className="text-xs font-semibold text-[#101828]">
                  Caption <span className="text-red-500">*</span>
                </label>
                <span className={`text-xs font-mono tabular-nums ${caption.length > MAX_CHARS * 0.9 ? 'text-amber-700' : 'text-[#64748B]'}`}>
                  {caption.length} / {MAX_CHARS}
                </span>
              </div>
              <textarea rows={6} maxLength={MAX_CHARS} value={caption}
                onChange={(e) => { setCaption(e.target.value); if (captionError) setCaptionError(''); }}
                placeholder="Write your caption, hook, and hashtags..."
                className={`w-full rounded-xl border px-3.5 py-3 text-sm text-[#101828] leading-relaxed ${
                  captionError ? 'border-red-400 bg-red-50/30' : 'border-[#E6EBF1]'
                }`} />
              {captionError && (
                <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">{captionError}</p>
              )}
              {selectedPlatforms.length>0 && (
                <div className="mt-4 rounded-xl border border-[#E6EBF1] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#101828]">Per-platform caption</p>
                    <span className="text-[11px] text-[#64748B]">Empty = main caption is used</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedPlatforms.map(pl=>(
                      <button key={pl} type="button" onClick={()=>setPreviewTab(pl)}
                        className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold border min-h-[32px] ${previewTab===pl?'bg-[#E8F9F2] border-[#16C784] text-[#101828]':'border-[#E6EBF1] text-[#64748B]'}`}>
                        {PLATFORM_META[pl].label}{platformCaptions[pl]?.trim()?' (custom)':''}
                      </button>))}
                  </div>
                  {selectedPlatforms.includes(previewTab) && (<>
                    <textarea rows={3} maxLength={PLATFORM_LIMITS[previewTab]}
                      value={platformCaptions[previewTab]??''}
                      onChange={e=>setPlatformCaptions(prev=>({...prev,[previewTab]:e.target.value}))}
                      placeholder={`Custom ${PLATFORM_META[previewTab].label} caption (optional)`}
                      aria-label={`Custom ${PLATFORM_META[previewTab].label} caption`}
                      className="w-full rounded-xl border border-[#E6EBF1] px-3.5 py-2.5 text-sm text-[#101828]" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono tabular-nums text-[#64748B]">{(platformCaptions[previewTab]??'').length} / {PLATFORM_LIMITS[previewTab]}</span>
                      {platformCaptions[previewTab] && <button type="button" onClick={()=>setPlatformCaptions(prev=>({...prev,[previewTab]:''}))} className="text-[11px] font-semibold underline underline-offset-2">Clear override</button>}
                    </div>
                  </>)}
                </div>
              )}
            </div>

            <div className="space-y-4 pt-2 border-t border-[#E6EBF1]">
              <div><label className="block text-xs font-semibold mb-1.5">First comment (optional)</label>
              <textarea rows={2} value={firstComment} onChange={e=>setFirstComment(e.target.value)} placeholder="Posted as the first comment where the platform supports it" className="w-full rounded-xl border border-[#E6EBF1] px-3.5 py-2.5 text-sm"/></div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div><label className="block text-xs font-semibold mb-1.5">Signature</label><div className="flex gap-1.5"><select defaultValue="" onChange={e=>{const x=signatures.find(i=>i.id===e.target.value); if(x)setCaption(c=>(c.trim()?c.trim()+'\n\n':'')+x.text); e.target.value='';}} className="flex-1 min-w-0 rounded-xl border border-[#E6EBF1] px-3 py-2.5 text-sm min-h-[44px]"><option value="">Insert signature…</option>{signatures.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
                <div className="flex gap-1.5 mt-1.5"><input value={newSig.name} onChange={e=>setNewSig({...newSig,name:e.target.value})} placeholder="Name" className="w-24 rounded-lg border border-[#E6EBF1] px-2 py-2 text-xs"/><input value={newSig.text} onChange={e=>setNewSig({...newSig,text:e.target.value})} placeholder="Signature text" className="flex-1 min-w-0 rounded-lg border border-[#E6EBF1] px-2 py-2 text-xs"/><button type="button" onClick={()=>{onSaveSignature?.(newSig.name,newSig.text);setNewSig({name:'',text:''});}} className="px-2.5 rounded-lg border border-[#E6EBF1] text-xs font-semibold">Save</button></div>
                {signatures.map(x=><span key={x.id} className="inline-flex items-center gap-1 mr-1 mt-1.5 text-[11px] bg-slate-100 rounded-full px-2 py-1">{x.name}<button type="button" aria-label={`Delete signature ${x.name}`} onClick={()=>onDeleteSignature?.(x.id)}>×</button></span>)}</div>
                <div><label className="block text-xs font-semibold mb-1.5">Hashtag group</label><select defaultValue="" onChange={e=>{const x=hashtagGroups.find(i=>i.id===e.target.value); if(x)setCaption(c=>(c.trim()?c.trim()+'\n\n':'')+x.hashtags); e.target.value='';}} className="w-full rounded-xl border border-[#E6EBF1] px-3 py-2.5 text-sm min-h-[44px]"><option value="">Insert hashtags…</option>{hashtagGroups.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>
                <div className="flex gap-1.5 mt-1.5"><input value={newHash.name} onChange={e=>setNewHash({...newHash,name:e.target.value})} placeholder="Name" className="w-24 rounded-lg border border-[#E6EBF1] px-2 py-2 text-xs"/><input value={newHash.text} onChange={e=>setNewHash({...newHash,text:e.target.value})} placeholder="#one #two" className="flex-1 min-w-0 rounded-lg border border-[#E6EBF1] px-2 py-2 text-xs"/><button type="button" onClick={()=>{onSaveHashtagGroup?.(newHash.name,newHash.text);setNewHash({name:'',text:''});}} className="px-2.5 rounded-lg border border-[#E6EBF1] text-xs font-semibold">Save</button></div>
                {hashtagGroups.map(x=><span key={x.id} className="inline-flex items-center gap-1 mr-1 mt-1.5 text-[11px] bg-slate-100 rounded-full px-2 py-1">{x.name}<button type="button" aria-label={`Delete hashtag group ${x.name}`} onClick={()=>onDeleteHashtagGroup?.(x.id)}>×</button></span>)}</div>
              </div>
              <div><label className="block text-xs font-semibold mb-1.5">Labels</label><div className="flex flex-wrap gap-1.5">
                {labels.map(l=>{const on=selectedLabels.includes(l.name);return <button type="button" key={l.id} onClick={()=>setSelectedLabels(on?selectedLabels.filter(x=>x!==l.name):[...selectedLabels,l.name])} className={`px-2.5 py-1.5 rounded-full text-xs font-semibold border ${on?'text-white':'bg-white'}`} style={on?{background:l.color,borderColor:l.color}:{borderColor:l.color,color:l.color}}>{l.name}</button>;})}
                <input value={newLabel} onChange={e=>setNewLabel(e.target.value)} placeholder="New label" className="rounded-full border border-[#E6EBF1] px-3 py-1.5 text-xs"/>
                <button type="button" onClick={()=>{onSaveLabel?.(newLabel,'#0F9D68'); if(newLabel.trim())setSelectedLabels([...selectedLabels,newLabel.trim()]); setNewLabel('');}} className="px-2.5 py-1.5 rounded-full border border-[#E6EBF1] text-xs font-semibold">Add</button>
              </div></div>
              {brandVoices.length>0&&<div><label className="block text-xs font-semibold mb-1.5">Brand voice</label><select defaultValue="" onChange={e=>{const x=brandVoices.find(i=>i.id===e.target.value); if(x&&x.sampleCaption)setCaption(x.sampleCaption); e.target.value='';}} className="w-full rounded-xl border border-[#E6EBF1] px-3 py-2.5 text-sm min-h-[44px]"><option value="">Apply sample caption…</option>{brandVoices.map(x=><option key={x.id} value={x.id}>{x.name}{x.tone?` — ${x.tone}`:''}</option>)}</select><p className="text-[11px] text-[#64748B] mt-1">Manage voices in Library. Applying replaces the caption with its sample.</p></div>}
              <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={recurring} onChange={e=>setRecurring(e.target.checked)} className="w-4 h-4 accent-[#16C784]"/>Recurring schedule</label>
              {recurring&&<div className="grid grid-cols-2 gap-3"><select value={frequency} onChange={e=>setFrequency(e.target.value as any)} className="rounded-xl border border-[#E6EBF1] px-3 py-2.5 text-sm min-h-[44px]"><option value="daily">Every day</option><option value="weekly">Every week</option></select><label className="text-xs font-semibold">Occurrences (2–12)<input type="number" min={2} max={12} value={occurrences} onChange={e=>setOccurrences(Math.min(12,Math.max(2,Number(e.target.value)||2)))} className="mt-1 w-full rounded-xl border border-[#E6EBF1] px-3 py-2.5 text-sm min-h-[44px]"/></label></div>}
              {defaultPostingTimes.length>0&&<div className="flex flex-wrap gap-1.5"><span className="text-xs font-semibold py-1.5">Default times:</span>{defaultPostingTimes.map(t=><button type="button" key={t} onClick={()=>setTime(t)} className={`px-2.5 py-1.5 rounded-full text-xs font-mono border ${time===t?'bg-[#E8F9F2] border-[#16C784]':'border-[#E6EBF1]'}`}>{t}</button>)}</div>}
            </div>

            <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-[#E6EBF1]">
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-[#101828] mb-1.5">Schedule date</label>
                <input type="date" value={date} min={formatDateKey(new Date())}
                  onChange={(e) => { setDate(e.target.value); setScheduleError(''); }}
                  className="w-full rounded-xl border border-[#E6EBF1] px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px]" />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-[#101828] mb-1.5">Schedule time (PKT)</label>
                <input type="time" value={time}
                  onChange={(e) => { setTime(e.target.value); setScheduleError(''); }}
                  className="w-full rounded-xl border border-[#E6EBF1] px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px]" />
              </div>
            </div>

            {scheduleError && (
              <p className="text-xs font-medium text-red-600" role="alert">{scheduleError}</p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button type="button" onClick={handleSaveDraft}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#E6EBF1] bg-white hover:bg-slate-50 text-sm font-semibold text-[#101828] transition-colors min-h-[44px]">
                <Save className="w-4 h-4" /> Save Draft
              </button>
              <button type="button" onClick={handleSchedule}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#16C784] hover:bg-[#12B074] text-[#101828] text-sm font-bold transition-colors min-h-[44px] shadow-sm">
                <Send className="w-4 h-4" /> Schedule Post
              </button>
            </div>
          </div>

          {/* Saved drafts */}
          <div className="card-surface overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-[#E6EBF1]">
              <h2 className="font-display text-sm font-bold text-[#101828]">Saved Drafts ({drafts.length})</h2>
            </div>
            {drafts.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-semibold text-[#101828]">No drafts saved yet</p>
                <p className="text-xs text-[#64748B] mt-1">Click Save Draft in the composer to store work in progress.</p>
              </div>
            ) : (
              <div className="divide-y divide-[#E6EBF1]">
                {drafts.map((draft) => (
                  <div key={draft.id} className="p-4 space-y-2.5 hover:bg-[#F8FAFC]">
                    <div className="flex items-start gap-3 min-w-0">
                      <MediaThumbnail src={draft.thumbnail} alt={draft.title}
                        className="w-16 h-11 rounded-xl object-cover shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#101828] break-words">{draft.title}</p>
                        <p className="text-xs text-[#64748B] mt-0.5 break-words">
                          {draft.projectName} · {draft.updatedAt}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {draft.platforms.map((pl) => (
                          <PlatformIcon key={pl} platform={pl}
                            className={`w-3.5 h-3.5 ${PLATFORM_META[pl].iconColor}`} />
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => loadDraft(draft)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#101828] min-h-[34px]">
                          <FileEdit className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button type="button" onClick={() => onDeleteDraft(draft.id)}
                          aria-label={`Delete draft ${draft.title}`}
                          className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 min-h-[34px] min-w-[34px] inline-flex items-center justify-center">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
