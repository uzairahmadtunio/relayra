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
import type { DraftPost, Platform, Project } from '../types';

const PLATFORMS: Platform[] = ['youtube', 'instagram', 'facebook', 'tiktok'];
const MAX_CHARS = 2200;

export function ComposerView({
  projects,
  drafts,
  initialDate,
  onSchedulePost,
  onSaveDraft,
  onDeleteDraft,
  onGoToQueue,
  onGoToCalendar,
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
  }) => void;
  onDeleteDraft: (id: string) => void;
  onGoToQueue: () => void;
  onGoToCalendar: () => void;
}) {
  const defaultProject = projects[0];
  const [editingDraftId, setEditingDraftId] = useState<string | undefined>(undefined);
  const [projectId, setProjectId] = useState(defaultProject?.id ?? '');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [selectedPlatforms, setSelectedPlatforms] = useState<Platform[]>(
    defaultProject?.platforms ?? ['instagram', 'youtube']
  );
  const [date, setDate] = useState(() => {
    if (initialDate) return initialDate;
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return formatDateKey(d);
  });
  const [time, setTime] = useState('17:30');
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
    setCaption('');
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
    setCaptionError('');
    setPlatformError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const previewThumb = mediaPreview ?? activeProject?.thumbnail;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1128]">
            Composer
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Schedule directly into your queue and calendar, or save unfinished ideas to Drafts.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={onGoToCalendar}
            className="px-3.5 py-2 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A1128] min-h-[40px]"
          >
            Calendar
          </button>
          <button
            type="button"
            onClick={onGoToQueue}
            className="px-3.5 py-2 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A1128] min-h-[40px]"
          >
            Publishing Queue
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <div className="lg:col-span-7 card-surface p-6 space-y-6">
          {editingDraftId && (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-[#E8F9F2] border border-[#16C784]/30 px-4 py-2.5 text-xs text-[#0A1128]">
              <span className="font-semibold">Editing saved draft</span>
              <button
                type="button"
                onClick={resetForm}
                className="font-semibold underline underline-offset-2"
              >
                Start fresh
              </button>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">
                Project workspace
              </label>
              <select
                value={projectId}
                onChange={(e) => handleProjectChange(e.target.value)}
                className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3.5 py-2.5 text-sm text-[#0A1128] min-h-[44px]"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}{p.active ? '' : ' (paused)'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">
                Post title (optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Launch teaser reel"
                className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm text-[#0A1128] min-h-[44px]"
              />
            </div>
          </div>

          {/* Drag & Drop Media Zone */}
          <div>
            <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">
              Media asset (Video or Cover) <span className="text-red-500">*</span>
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileRef.current?.click()}
              className={`rounded-xl border-2 border-dashed p-7 text-center cursor-pointer transition-colors ${
                dragging
                  ? 'border-[#16C784] bg-[#E8F9F2]'
                  : 'border-slate-300 bg-[#F8FAFC] hover:border-[#16C784]'
              }`}
            >
              <input
                ref={fileRef}
                type="file"
                accept="video/*,image/*"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
              {mediaFileName ? (
                <div className="flex items-center justify-center gap-3">
                  <FileVideo className="w-5 h-5 text-[#16C784]" />
                  <span className="text-sm font-medium text-[#0A1128] truncate">
                    {mediaFileName}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMediaFileName(null);
                      setMediaPreview(null);
                    }}
                    aria-label="Remove attached file"
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Upload className="w-6 h-6 text-[#64748B] mx-auto" />
                  <p className="text-sm font-semibold text-[#0A1128]">
                    Drag and drop MP4, MOV, or JPG here
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Or click to browse local media files
                  </p>
                </div>
              )}
            </div>
            {mediaError && (
              <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                {mediaError}
              </p>
            )}
          </div>

          {/* Caption + Character Counter */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#0A1128]">
                Caption <span className="text-red-500">*</span>
              </label>
              <span
                className={`text-xs font-mono tabular-nums ${
                  caption.length > MAX_CHARS * 0.9 ? 'text-amber-700' : 'text-[#64748B]'
                }`}
              >
                {caption.length} / {MAX_CHARS}
              </span>
            </div>
            <textarea
              rows={5}
              maxLength={MAX_CHARS}
              value={caption}
              onChange={(e) => {
                setCaption(e.target.value);
                if (captionError) setCaptionError('');
              }}
              placeholder="Write your caption, hook, and hashtags..."
              className={`w-full rounded-lg border px-3.5 py-3 text-sm text-[#0A1128] leading-relaxed ${
                captionError ? 'border-red-400 bg-red-50/30' : 'border-[#E6EBF1]'
              }`}
            />
            {captionError && (
              <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                {captionError}
              </p>
            )}
          </div>

          {/* Platform Checkboxes */}
          <div>
            <label className="block text-xs font-semibold text-[#0A1128] mb-2">
              Publish to platforms <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PLATFORMS.map((pl) => {
                const checked = selectedPlatforms.includes(pl);
                return (
                  <button
                    key={pl}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => togglePlatform(pl)}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors min-h-[44px] ${
                      checked
                        ? 'border-[#16C784] bg-[#E8F9F2] text-[#0A1128]'
                        : platformError
                        ? 'border-red-300 bg-white text-[#64748B]'
                        : 'border-[#E6EBF1] bg-white text-[#64748B] hover:border-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <PlatformIcon
                        platform={pl}
                        className={`w-3.5 h-3.5 ${PLATFORM_META[pl].iconColor}`}
                      />
                      {PLATFORM_META[pl].label}
                    </span>
                    {checked && <Check className="w-3.5 h-3.5 text-[#0F9D68]" />}
                  </button>
                );
              })}
            </div>
            {platformError && (
              <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                {platformError}
              </p>
            )}
          </div>

          {/* Schedule Date / Time */}
          <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-[#E6EBF1]">
            <div>
              <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">
                Schedule date
              </label>
              <input
                type="date"
                value={date}
                min={formatDateKey(new Date())}
                onChange={(e) => { setDate(e.target.value); setScheduleError(''); }}
                className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">
                Schedule time (PKT)
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => { setTime(e.target.value); setScheduleError(''); }}
                className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px]"
              />
            </div>
          </div>

          {scheduleError && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {scheduleError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-sm font-semibold text-[#0A1128] transition-colors min-h-[44px]"
            >
              <Save className="w-4 h-4" />
              Save Draft
            </button>
            <button
              type="button"
              onClick={handleSchedule}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-sm font-semibold transition-colors min-h-[44px]"
            >
              <Send className="w-4 h-4" />
              Schedule Post
            </button>
          </div>
        </div>

        {/* Right Column: Live Preview + Drafts List */}
        <div className="lg:col-span-5 space-y-6">
          <div className="card-surface overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E6EBF1] flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#0A1128]">Release Preview</h2>
              <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B] font-mono tabular-nums">
                <Calendar className="w-3.5 h-3.5" />
                {date} · {time}
              </span>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[#0A1128] text-[#16C784] text-xs font-bold flex items-center justify-center shrink-0">
                  {(activeProject?.name ?? 'RL').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0A1128] truncate">
                    {activeProject?.name}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {selectedPlatforms.length > 0
                      ? selectedPlatforms.map((pl) => PLATFORM_META[pl].label).join(' · ')
                      : 'No platforms selected'}
                  </p>
                </div>
              </div>

              <div className="aspect-video rounded-xl overflow-hidden bg-slate-900">
                {previewThumb && (
                  <img
                    src={previewThumb}
                    alt="Post preview cover"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <div>
                <p className="text-sm font-bold text-[#0A1128]">
                  {title.trim() || 'Your post headline will appear here'}
                </p>
                <p className="mt-1.5 text-xs text-[#475569] whitespace-pre-wrap leading-relaxed">
                  {caption.trim() ||
                    'Start typing a caption to preview how your copy reads below the cover frame.'}
                </p>
              </div>
            </div>
          </div>

          {/* Saved Drafts List */}
          <div className="card-surface overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E6EBF1] flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#0A1128]">
                Saved Drafts ({drafts.length})
              </h2>
            </div>

            {drafts.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-semibold text-[#0A1128]">No drafts saved yet</p>
                <p className="text-xs text-[#64748B] mt-1">
                  Click Save Draft in the composer to store work in progress.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#E6EBF1]">
                {drafts.map((draft) => (
                  <div key={draft.id} className="p-4 space-y-2.5 hover:bg-[#F8FAFC]">
                    <div className="flex items-start gap-3">
                      <MediaThumbnail
                        src={draft.thumbnail}
                        alt={draft.title}
                        className="w-16 h-11 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#0A1128] truncate">
                          {draft.title}
                        </p>
                        <p className="text-xs text-[#64748B] mt-0.5 truncate">
                          {draft.projectName} · {draft.updatedAt}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {draft.platforms.map((pl) => (
                          <PlatformIcon
                            key={pl}
                            platform={pl}
                            className={`w-3.5 h-3.5 ${PLATFORM_META[pl].iconColor}`}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => loadDraft(draft)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6EBF1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A1128] min-h-[34px]"
                        >
                          <FileEdit className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDraft(draft.id)}
                          aria-label={`Delete draft ${draft.title}`}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 min-h-[34px] min-w-[34px] inline-flex items-center justify-center"
                        >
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
