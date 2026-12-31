import React, { useState } from 'react';
import { LayoutGrid, List, PenSquare, Plus, Trash2 } from 'lucide-react';
import type { ContentIdea, IdeaStatus, Project, TeamMember } from '../types';
const COLS:{id:IdeaStatus;label:string}[]=[{id:'idea',label:'Ideas'},{id:'drafting',label:'Drafting'},{id:'ready',label:'Ready'},{id:'done',label:'Done'}];
export function IdeasView({ideas,projects,team=[],currentUser='',onSave,onDelete,onSendToComposer}:{ideas:ContentIdea[];projects:Project[];team?:TeamMember[];currentUser?:string;onSave:(v:any)=>void;onDelete:(id:string)=>void;onSendToComposer:(i:ContentIdea)=>void}){
 const [mode,setMode]=useState<'kanban'|'list'>('kanban'); const [title,setTitle]=useState(''); const [notes,setNotes]=useState(''); const [projectId,setProjectId]=useState(''); const [labels,setLabels]=useState(''); const [assignee,setAssignee]=useState(''); const [noteDraft,setNoteDraft]=useState<Record<string,string>>({}); const [assigneeFilter,setAssigneeFilter]=useState('all');
 const add=()=>{if(!title.trim())return; onSave({title,notes,projectId:projectId||undefined,assignee:assignee||undefined,ideaNotes:[],labels:labels.split(',').map(x=>x.trim()).filter(Boolean),status:'idea'}); setTitle('');setNotes('');setLabels('');setAssignee('');};
 const card=(i:ContentIdea)=>(<div key={i.id} className="card-surface p-4 space-y-2 min-w-0">
   <p className="font-semibold text-sm text-[#101828] break-words">{i.title}</p>
   {i.notes&&<p className="text-xs text-[#64748B] whitespace-pre-wrap break-words">{i.notes}</p>}
   <p className="text-[11px] text-[#64748B]">{projects.find(p=>p.id===i.projectId)?.name||'No project'}{i.labels.length?` · ${i.labels.join(', ')}`:''}</p>
   <label className="block text-[11px] font-semibold text-[#64748B]">Assignee
     <select aria-label="Idea assignee" value={i.assignee||''} onChange={e=>onSave({...i,assignee:e.target.value||undefined})} className="mt-1 w-full rounded-lg border border-[#E6EBF1] px-2 py-1.5 text-xs min-h-[36px] text-[#101828]">
       <option value="">Unassigned</option>{currentUser&&<option value={currentUser}>{currentUser} (me)</option>}
       {team.filter(m=>m.name!==currentUser).map(m=><option key={m.id} value={m.name}>{m.name}</option>)}
       {i.assignee&&i.assignee!==currentUser&&!team.some(m=>m.name===i.assignee)&&<option value={i.assignee}>{i.assignee}</option>}
     </select></label>
   <details><summary className="text-xs font-semibold cursor-pointer py-1">Notes &amp; activity ({i.ideaNotes?.length||0})</summary>
     <div className="mt-1.5 space-y-1.5">
       {(i.ideaNotes||[]).map(n=><p key={n.id} className="text-xs bg-[#F8FAFC] border border-[#E6EBF1] rounded-lg px-2.5 py-1.5 break-words"><span className="font-semibold">{n.author}</span> <span className="text-[#94A3B8]">{new Date(n.createdAt).toLocaleDateString()}</span><br/>{n.text}</p>)}
       <div className="flex gap-1.5">
         <input value={noteDraft[i.id]||''} onChange={e=>setNoteDraft({...noteDraft,[i.id]:e.target.value})} placeholder="Add a note…" aria-label="Add idea note" className="flex-1 min-w-0 rounded-lg border border-[#E6EBF1] px-2.5 py-1.5 text-xs min-h-[36px]"/>
         <button onClick={()=>{const t=(noteDraft[i.id]||'').trim(); if(!t)return; onSave({...i,ideaNotes:[...(i.ideaNotes||[]),{id:`note-${Date.now()}`,author:currentUser||'Me',text:t,createdAt:new Date().toISOString()}]}); setNoteDraft({...noteDraft,[i.id]:''});}} className="px-2.5 rounded-lg border border-[#E6EBF1] text-xs font-semibold min-h-[36px]">Add</button>
       </div>
     </div></details>
   <div className="flex flex-wrap gap-1.5">
     <select aria-label="Idea status" value={i.status} onChange={e=>onSave({...i,status:e.target.value})} className="rounded-lg border border-[#E6EBF1] px-2 py-1.5 text-xs min-h-[36px]">{COLS.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select>
     <button onClick={()=>onSendToComposer(i)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#16C784] text-[#101828] text-xs font-bold min-h-[36px]"><PenSquare className="w-3.5 h-3.5"/>Composer</button>
     <button aria-label="Delete idea" onClick={()=>{if(window.confirm('Delete this idea?'))onDelete(i.id);}} className="p-2 text-slate-400 hover:text-red-600 min-h-[36px]"><Trash2 className="w-4 h-4"/></button>
   </div></div>);
 return <div className="space-y-6">
  <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="font-display text-2xl sm:text-3xl font-bold text-[#101828]">Ideas Board</h1><p className="text-sm text-[#64748B] mt-1">Capture ideas for this workspace, move them along, then send one to Composer.</p></div>
  <div className="flex flex-wrap gap-2">
  <select value={assigneeFilter} onChange={e=>setAssigneeFilter(e.target.value)} aria-label="Filter by assignee" className="rounded-xl border border-[#E6EBF1] bg-white px-3 py-2 text-xs font-semibold min-h-[40px]"><option value="all">All assignees</option><option value="unassigned">Unassigned</option>{[...new Set(ideas.map(i=>i.assignee).filter(Boolean))].map(a=><option key={a} value={a}>{a}</option>)}</select>
  {(['kanban','list'] as const).map(m=><button key={m} onClick={()=>setMode(m)} className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold min-h-[40px] ${mode===m?'border-[#16C784] bg-[#E8F9F2]':'border-[#E6EBF1] bg-white'}`}>{m==='kanban'?<LayoutGrid className="w-4 h-4"/>:<List className="w-4 h-4"/>}{m==='kanban'?'Kanban':'List'}</button>)}</div></div>
  <div className="card-surface p-5 grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
    <input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Idea title *" className="rounded-xl border border-[#E6EBF1] px-3 py-2.5 text-sm min-h-[44px]"/>
    <input value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Notes / hook" className="rounded-xl border border-[#E6EBF1] px-3 py-2.5 text-sm min-h-[44px]"/>
    <select value={projectId} onChange={e=>setProjectId(e.target.value)} className="rounded-xl border border-[#E6EBF1] px-3 py-2.5 text-sm min-h-[44px]"><option value="">No project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
    <input value={labels} onChange={e=>setLabels(e.target.value)} placeholder="Labels, comma separated" className="rounded-xl border border-[#E6EBF1] px-3 py-2.5 text-sm min-h-[44px]"/>
    <select value={assignee} onChange={e=>setAssignee(e.target.value)} aria-label="Assignee" className="rounded-xl border border-[#E6EBF1] px-3 py-2.5 text-sm min-h-[44px]"><option value="">Unassigned</option>{currentUser&&<option value={currentUser}>{currentUser} (me)</option>}{team.filter(m=>m.name!==currentUser).map(m=><option key={m.id} value={m.name}>{m.name}</option>)}</select>
    <button onClick={add} disabled={!title.trim()} className="inline-flex justify-center items-center gap-1.5 rounded-xl bg-[#16C784] disabled:opacity-50 text-[#101828] text-sm font-bold min-h-[44px]"><Plus className="w-4 h-4"/>Add idea</button>
  </div>
  {ideas.length===0?<div className="card-surface p-10 text-center"><p className="font-semibold">No ideas yet</p><p className="text-sm text-[#64748B] mt-1">Add your first real idea above — nothing is pre-filled.</p></div>:
  mode==='list'?<div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{ideas.filter(i=>assigneeFilter==='all'||(assigneeFilter==='unassigned'?!i.assignee:i.assignee===assigneeFilter)).map(card)}</div>:
  <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">{COLS.map(c=>{const items=ideas.filter(i=>i.status===c.id&&(assigneeFilter==='all'||(assigneeFilter==='unassigned'?!i.assignee:i.assignee===assigneeFilter)));return <section key={c.id} className="rounded-2xl bg-[#F1F5F9] p-3 space-y-3 min-w-0"><h2 className="text-sm font-bold px-1">{c.label} <span className="text-[#64748B]">({items.length})</span></h2>{items.length?items.map(card):<p className="text-xs text-[#64748B] px-1 pb-2">Empty</p>}</section>;})}</div>}
 </div>;
}
