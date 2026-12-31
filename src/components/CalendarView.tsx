import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Plus, RotateCcw } from 'lucide-react';
import { PLATFORM_META, PlatformIcon } from './BrandIcons';
import { MediaThumbnail, StatusIndicator } from './UiPrimitives';
import { formatDateKey } from '../store/seedData';
import type { Project, QueuedPost } from '../types';
import { destinationLabel } from './projectGuards';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView({
  posts,
  projects,
  onOpenComposerForDate,
  onRetry,
  onReschedule,
}: {
  posts: QueuedPost[];
  projects: Project[];
  onOpenComposerForDate: (dateKey: string) => void;
  onRetry: (id: string) => void;
  onReschedule?: (id:string,dateKey:string)=>boolean;
}) {
  const today = useMemo(() => new Date(), []);
  const todayKey = formatDateKey(today);
  const [viewDate, setViewDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [calView,setCalView]=useState<'month'|'week'|'day'|'feed'>('month');
  const [hideTimes,setHideTimes]=useState(()=>{try{return localStorage.getItem('relayra-cal-hide-times')==='1';}catch{return false;}}); const toggleHideTimes=(v:boolean)=>{setHideTimes(v);try{localStorage.setItem('relayra-cal-hide-times',v?'1':'0');}catch{}};
  const [dragId,setDragId]=useState<string|null>(null); const [dropKey,setDropKey]=useState<string|null>(null); const [dragMsg,setDragMsg]=useState('');
  const dropOnDay=(key:string)=>{ if(!dragId||!onReschedule)return; const post=posts.find(x=>x.id===dragId);
    if(post&&post.dateKey!==key){ const ok=onReschedule(dragId,key); setDragMsg(ok?`Moved "${post.title}" to ${key} (${post.timeSlot}).`:'Could not move — the new slot must be in the future and the entry editable.'); if(ok)setSelectedDateKey(key); }
    setDragId(null); setDropKey(null); };

  const projectAccentMap = useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p) => map.set(p.id, p.accentColor));
    return map;
  }, [projects]);

  const visiblePosts = useMemo(
    () =>
      projectFilter === 'all'
        ? posts
        : posts.filter((post) => post.projectId === projectFilter),
    [posts, projectFilter]
  );

  const postsByDate = useMemo(() => {
    const map = new Map<string, QueuedPost[]>();
    visiblePosts.forEach((post) => {
      const list = map.get(post.dateKey) ?? [];
      list.push(post);
      map.set(post.dateKey, list);
    });
    return map;
  }, [visiblePosts]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDayIdx = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: { key: string; day: number | null }[] = [];
  for (let i = 0; i < firstDayIdx; i++) {
    cells.push({ key: `pad-${i}`, day: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const key = formatDateKey(new Date(year, month, d));
    cells.push({ key, day: d });
  }

  const monthLabel = viewDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const selectedPosts = (postsByDate.get(selectedDateKey) ?? []).sort((a, b) =>
    a.timeSlot.localeCompare(b.timeSlot)
  );

  const upcomingPosts = visiblePosts
    .filter((post) => post.status === 'scheduled' || post.status === 'publishing')
    .sort((a, b) => `${a.dateKey} ${a.timeSlot}`.localeCompare(`${b.dateKey} ${b.timeSlot}`))
    .slice(0, 5);
  const queueCounts = {
    upcoming: visiblePosts.filter((post) => post.status === 'scheduled').length,
    publishing: visiblePosts.filter((post) => post.status === 'publishing').length,
    published: visiblePosts.filter((post) => post.status === 'published').length,
    paused: visiblePosts.filter((post) => post.status === 'paused').length,
  };

  const shiftMonth = (delta: number) => {
    setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101828]">
            Editorial Calendar &amp; Publishing Queue
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Plan, schedule and track your content. Click any day to inspect its posts. Times are exact while RELAYRA is open; with the browser closed the free-plan daily server check (08:00 PKT) can publish later than the slot.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <select
            value={projectFilter}
            aria-label="Filter calendar by project"
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-xl border border-[#E6EBF1] bg-white px-3.5 py-2 text-xs font-semibold text-[#101828] min-h-[42px]"
          >
            <option value="all">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onOpenComposerForDate(selectedDateKey)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16C784] hover:bg-[#12B074] text-[#101828] text-xs font-bold shadow-sm transition-colors min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            Schedule for {selectedDateKey.slice(5)}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg" role="tablist" aria-label="Calendar view">
          {(['month','week','day','feed'] as const).map(v=>(
            <button key={v} type="button" role="tab" aria-selected={calView===v} onClick={()=>setCalView(v)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold capitalize min-h-[36px] ${calView===v?'bg-white text-[#101828] shadow-xs':'text-[#64748B]'}`}>{v}</button>))}
        </div>
        <span className="text-[11px] text-[#64748B]">Drag a scheduled post chip onto another day to reschedule (same time).</span>
        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#101828] cursor-pointer min-h-[36px]"><input type="checkbox" checked={hideTimes} onChange={e=>toggleHideTimes(e.target.checked)} className="w-4 h-4 accent-[#16C784]"/>Hide timeslots</label>
        {dragMsg && <span className="text-[11px] font-semibold text-[#0F9D68]" role="status">{dragMsg}</span>}
      </div>

      {calView==='feed' ? (
        <div className="card-surface overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#E6EBF1]"><h2 className="font-display text-base font-bold text-[#101828]">Feed — chronological</h2></div>
          {visiblePosts.length===0 ? <p className="p-8 text-center text-sm text-[#64748B]">No posts yet. Schedule one in Composer.</p> :
          <div className="divide-y divide-[#E6EBF1]">{[...visiblePosts].sort((a,b)=>`${a.dateKey} ${a.timeSlot}`.localeCompare(`${b.dateKey} ${b.timeSlot}`)).map(post=>(
            <button key={post.id} type="button" onClick={()=>{setSelectedDateKey(post.dateKey);setCalView('day');}} className="w-full px-5 sm:px-6 py-3.5 flex items-center gap-3 text-left hover:bg-[#F8FAFC]">
              <MediaThumbnail src={post.thumbnail} alt={post.title}/>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-[#101828] break-words">{post.title}</span>
              <span className="block text-xs text-[#64748B] tabular-nums">{post.dateKey} · {post.timeSlot} · {post.projectName} → {destinationLabel(post,projects.find(pr=>pr.id===post.projectId))}</span></span>
              <StatusIndicator status={post.status}/>
            </button>))}</div>}
        </div>
      ) : calView==='day' ? (
        <div className="card-surface overflow-hidden max-w-2xl">
          <div className="px-5 sm:px-6 py-4 border-b border-[#E6EBF1] flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#101828] tabular-nums">{selectedDateKey}</h2>
            <div className="flex gap-1.5">
              <button type="button" aria-label="Previous day" onClick={()=>{const d=new Date(selectedDateKey+'T12:00');d.setDate(d.getDate()-1);setSelectedDateKey(formatDateKey(d));}} className="p-2 rounded-lg border border-[#E6EBF1] min-h-[36px] min-w-[36px]"><ChevronLeft className="w-4 h-4"/></button>
              <button type="button" onClick={()=>setSelectedDateKey(todayKey)} className="px-3 py-1.5 rounded-lg border border-[#E6EBF1] text-xs font-semibold min-h-[36px]">Today</button>
              <button type="button" aria-label="Next day" onClick={()=>{const d=new Date(selectedDateKey+'T12:00');d.setDate(d.getDate()+1);setSelectedDateKey(formatDateKey(d));}} className="p-2 rounded-lg border border-[#E6EBF1] min-h-[36px] min-w-[36px]"><ChevronRight className="w-4 h-4"/></button>
            </div>
          </div>
          {selectedPosts.length===0 ? <div className="p-8 text-center space-y-3"><p className="text-sm font-semibold text-[#101828]">No posts this day</p>
            <button type="button" onClick={()=>onOpenComposerForDate(selectedDateKey)} className="px-4 py-2 rounded-xl bg-[#16C784] text-[#101828] text-xs font-bold min-h-[38px]">Schedule Post</button></div>
          : <div className="divide-y divide-[#E6EBF1]">
            {!hideTimes && Array.from({length:24},(_,h)=>{const hh=String(h).padStart(2,'0'); const slot=selectedPosts.filter(x=>x.timeSlot.startsWith(hh+':')); return (
              <div key={hh} className="flex gap-3 px-4 py-1.5 items-start"><span className="text-[11px] font-mono tabular-nums text-[#94A3B8] w-12 shrink-0 pt-1">{hh}:00</span>
              <div className="flex-1 min-w-0 space-y-1">{slot.length?slot.map(post=><p key={post.id} className="text-xs font-semibold text-[#101828] break-words">{post.timeSlot} · {post.title} <span className="font-normal text-[#64748B]">({PLATFORM_META[post.platform].label})</span></p>):<p className="text-[11px] text-[#CBD5E1]">—</p>}</div></div>);})}
            {hideTimes && selectedPosts.map(post=>(
            <div key={post.id} className="p-4 flex items-center gap-3"><span className="text-xs font-mono font-bold tabular-nums w-12 shrink-0">{post.timeSlot}</span>
              <MediaThumbnail src={post.thumbnail} alt={post.title}/>
              <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-[#101828] break-words">{post.title}</p>
              <p className="text-xs text-[#64748B] break-words">{post.projectName} → {destinationLabel(post,projects.find(pr=>pr.id===post.projectId))} · {PLATFORM_META[post.platform].label}</p></div>
              <StatusIndicator status={post.status}/></div>))}</div>}
        </div>
      ) : calView==='week' ? (
        <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
          {Array.from({length:7},(_,i)=>{const base=new Date(selectedDateKey+'T12:00');const d=new Date(base);d.setDate(base.getDate()-base.getDay()+i);const key=formatDateKey(d);const dayPosts=postsByDate.get(key)??[];return (
            <div key={key} onDragOver={e=>{e.preventDefault();setDropKey(key);}} onDragLeave={()=>setDropKey(null)} onDrop={e=>{e.preventDefault();dropOnDay(key);}}
              className={`card-surface p-3 min-h-[140px] space-y-2 ${dropKey===key?'ring-2 ring-[#16C784]':''} ${key===todayKey?'border-[#16C784]':''}`}>
              <button type="button" onClick={()=>{setSelectedDateKey(key);setCalView('day');}} className="w-full text-left">
                <span className="block text-[11px] font-semibold text-[#64748B]">{WEEKDAYS[d.getDay()]}</span>
                <span className="block text-base font-bold text-[#101828] tabular-nums">{d.getDate()}</span></button>
              {dayPosts.map(post=>(
                <div key={post.id} draggable={post.status==='scheduled'||post.status==='paused'} onDragStart={()=>setDragId(post.id)} onDragEnd={()=>{setDragId(null);setDropKey(null);}}
                  title="Drag to another day to reschedule"
                  className="px-2 py-1.5 rounded-lg border border-[#E6EBF1] bg-[#F5F7FA] text-[11px] cursor-grab active:cursor-grabbing">
                  {!hideTimes&&<span className="font-mono tabular-nums font-semibold">{post.timeSlot} </span>}{PLATFORM_META[post.platform].short} · <span className="break-words">{post.title}</span>
                </div>))}
              {dayPosts.length===0&&<p className="text-[11px] text-[#94A3B8]">Empty</p>}
            </div>);})}
        </div>
      ) : (
      <div className="grid xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 card-surface overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6EBF1] flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-bold text-[#101828]">{monthLabel}</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
                  setSelectedDateKey(todayKey);
                }}
                className="px-3 py-1.5 rounded-lg border border-[#E6EBF1] hover:bg-slate-50 text-xs font-semibold text-[#101828] min-h-[36px]"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="p-2 rounded-lg border border-[#E6EBF1] hover:bg-slate-50 text-[#101828] min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="p-2 rounded-lg border border-[#E6EBF1] hover:bg-slate-50 text-[#101828] min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-[#E6EBF1] bg-[#F8FAFC]">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="px-1 sm:px-2 py-2.5 text-center text-[11px] font-semibold text-[#64748B]"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 auto-rows-[minmax(76px,auto)] sm:auto-rows-[minmax(108px,auto)] bg-[#E6EBF1] gap-px">
            {cells.map((cell) => {
              if (!cell.day) {
                return <div key={cell.key} className="bg-[#FAFBFD]" />;
              }
              const dayPosts = postsByDate.get(cell.key) ?? [];
              const isToday = cell.key === todayKey;
              const isSelected = cell.key === selectedDateKey;

              return (
                <button
                  key={cell.key}
                  type="button"
                  onDragOver={(e)=>{e.preventDefault();setDropKey(cell.key);}}
                  onDragLeave={()=>setDropKey(null)}
                  onDrop={(e)=>{e.preventDefault();dropOnDay(cell.key);}}
                  onClick={() => setSelectedDateKey(cell.key)}
                  className={`p-1.5 sm:p-2 text-left flex flex-col gap-1 transition-colors ${
                    isSelected
                      ? 'bg-[#E8F9F2]/60 ring-2 ring-inset ring-[#16C784]'
                      : 'bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold tabular-nums ${
                      isToday ? 'bg-[#101828] text-white' : 'text-[#101828]'
                    }`}
                  >
                    {cell.day}
                  </span>

                  <div className="space-y-1 w-full overflow-hidden">
                    {dayPosts.slice(0, 3).map((post) => {
                      const accent = projectAccentMap.get(post.projectId) ?? '#16C784';
                      const chipBg =
                        post.status === 'failed'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : post.status === 'published'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : post.status === 'publishing'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-[#F5F7FA] text-[#101828] border-[#E6EBF1]';
                      return (
                        <div
                          key={post.id}
                          draggable={post.status==='scheduled'||post.status==='paused'}
                          onDragStart={(e)=>{e.stopPropagation();setDragId(post.id);}}
                          onDragEnd={()=>{setDragId(null);setDropKey(null);}}
                          title="Drag to another day to reschedule"
                          className={`hidden sm:flex cursor-grab active:cursor-grabbing items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium truncate ${chipBg}`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: post.status === 'failed' ? '#DC2626' : accent }}
                          />
                          {!hideTimes&&<span className="font-mono tabular-nums shrink-0">{post.timeSlot}</span>}
                          <span className="font-semibold shrink-0">
                            {PLATFORM_META[post.platform].short}
                          </span>
                          <span className="break-words">{post.projectName} → {destinationLabel(post, projects.find((pr) => pr.id === post.projectId))}</span>
                        </div>
                      );
                    })}
                    {dayPosts.length > 0 && (
                      <div className="sm:hidden flex flex-wrap gap-1 pt-0.5">
                        {dayPosts.slice(0, 4).map((post) => (
                          <span
                            key={post.id}
                            className="w-1.5 h-1.5 rounded-full"
                            style={{
                              backgroundColor:
                                post.status === 'failed'
                                  ? '#DC2626'
                                  : projectAccentMap.get(post.projectId) ?? '#16C784',
                            }}
                          />
                        ))}
                      </div>
                    )}
                    {dayPosts.length > 3 && (
                      <p className="hidden sm:block text-[10px] font-semibold text-[#64748B] pl-1 tabular-nums">
                        +{dayPosts.length - 3} more
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-4 space-y-6 min-w-0">
        <div className="card-surface overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#E6EBF1]">
            <h2 className="font-display text-base font-bold text-[#101828]">Publishing Queue</h2>
            <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold tabular-nums">
              <span className="px-2.5 py-1 rounded-full bg-[#E8F9F2] text-[#0F9D68] border border-[#16C784]/30">Upcoming ({queueCounts.upcoming})</span>
              <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">Publishing ({queueCounts.publishing})</span>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">Published ({queueCounts.published})</span>
            </div>
          </div>
          {upcomingPosts.length === 0 ? (
            <p className="px-5 sm:px-6 py-5 text-xs text-[#64748B]">Nothing upcoming in the queue yet.</p>
          ) : (
            <div className="divide-y divide-[#E6EBF1]">
              {upcomingPosts.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => setSelectedDateKey(post.dateKey)}
                  className="w-full px-5 sm:px-6 py-3 flex items-center gap-3 text-left hover:bg-[#F8FAFC] transition-colors"
                >
                  <MediaThumbnail src={post.thumbnail} alt={post.title} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#101828] break-words">{post.title}</span>
                    <span className="block text-xs text-[#64748B] tabular-nums break-words">
                      {post.dateKey} · {post.timeSlot} · {PLATFORM_META[post.platform].label}
                    </span>
                  </span>
                  <StatusIndicator status={post.status} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="card-surface overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#E6EBF1]">
            <p className="text-xs font-medium text-[#16C784]">
              {selectedDateKey === todayKey ? "Today's Schedule" : 'Selected Day Schedule'}
            </p>
            <h2 className="font-display text-lg font-bold text-[#101828] tabular-nums mt-0.5">
              {selectedDateKey}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              {selectedPosts.length} queued platform {selectedPosts.length === 1 ? 'entry' : 'entries'}
            </p>
          </div>

          {selectedPosts.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-[#101828]">No posts scheduled</p>
              <p className="text-xs text-[#64748B]">
                {projectFilter !== 'all'
                  ? 'Try switching to All projects or schedule a release for this day.'
                  : 'Fill this open day by scheduling a post in Composer.'}
              </p>
              <button
                type="button"
                onClick={() => onOpenComposerForDate(selectedDateKey)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16C784] hover:bg-[#12B074] text-[#101828] text-xs font-bold shadow-sm min-h-[38px]"
              >
                <Plus className="w-3.5 h-3.5" />
                Schedule Post
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E6EBF1]">
              {selectedPosts.map((post) => (
                <div key={post.id} className="p-4 space-y-2.5 hover:bg-[#F8FAFC] transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#101828] tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-[#16C784]" />
                      {post.timeSlot}
                    </span>
                    <StatusIndicator status={post.status} />
                  </div>
                  <div className="flex items-center gap-3">
                    <MediaThumbnail src={post.thumbnail} alt={post.title} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#101828] break-words">{post.title}</p>
                      <div className="flex items-center gap-2 text-xs text-[#64748B] mt-0.5">
                        <span className="break-words">{post.projectName} → {destinationLabel(post, projects.find((pr) => pr.id === post.projectId))}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <PlatformIcon
                            platform={post.platform}
                            className={`w-3.5 h-3.5 ${PLATFORM_META[post.platform].iconColor}`}
                          />
                          {PLATFORM_META[post.platform].label}
                        </span>
                      </div>
                    </div>
                  </div>
                  {post.status === 'failed' && (
                    <button
                      type="button"
                      onClick={() => onRetry(post.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#101828] text-white text-xs font-semibold min-h-[34px]"
                    >
                      <RotateCcw className="w-3 h-3 text-[#16C784]" />
                      Retry {PLATFORM_META[post.platform].label}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        </div>
      </div>
      )}
    </div>
  );
}
