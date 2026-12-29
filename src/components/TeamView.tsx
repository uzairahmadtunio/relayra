import React, { useState } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { Modal } from './UiPrimitives';
import type { Project, TeamMember, TeamRole } from '../types';

const ROLES: TeamRole[] = ['Owner', 'Admin', 'Manager', 'Editor', 'Viewer'];

const ROLE_BADGE_STYLE: Record<TeamRole, string> = {
  Owner: 'bg-[#0A1128] text-white',
  Admin: 'bg-[#E8F9F2] text-[#0F9D68] border border-[#16C784]/40',
  Manager: 'bg-sky-50 text-sky-800 border border-sky-200',
  Editor: 'bg-slate-100 text-slate-800 border border-slate-200',
  Viewer: 'bg-slate-50 text-slate-600 border border-slate-200',
};

export function TeamView({
  team,
  projects,
  onInvite,
  onUpdateRole,
  onRemove,
}: {
  team: TeamMember[];
  projects: Project[];
  onInvite: (payload: {
    name: string;
    email: string;
    role: TeamRole;
    projectsAccess: string[];
  }) => void;
  onUpdateRole: (id: string, role: TeamRole) => void;
  onRemove: (id: string) => void;
}) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<TeamRole>('Manager');
  const [selectedProjects, setSelectedProjects] = useState<string[]>(['All projects']);
  const [error, setError] = useState('');

  const deriveName = (rawName: string, rawEmail: string) => {
    if (rawName.trim()) return rawName.trim();
    const prefix = rawEmail.split('@')[0] || 'Member';
    return prefix
      .split(/[._-]+/)
      .filter(Boolean)
      .map((part) => part[0].toUpperCase() + part.slice(1))
      .join(' ');
  };

  const submitInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid work email address.');
      return;
    }
    if (team.some((m) => m.email.toLowerCase() === email.trim().toLowerCase())) {
      setError('A member with this email is already in the team.');
      return;
    }
    onInvite({
      name: deriveName(name, email.trim()),
      email: email.trim(),
      role,
      projectsAccess: selectedProjects.length ? selectedProjects : ['All projects'],
    });
    setName('');
    setEmail('');
    setRole('Manager');
    setSelectedProjects(['All projects']);
    setError('');
    setInviteOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1128]">
            Team & Permissions
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            {team.length} workspace members across Owner, Admin, Manager, Editor, and Viewer roles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-sm font-semibold transition-colors min-h-[44px] self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          Invite Member
        </button>
      </div>

      <div className="card-surface overflow-hidden">
        {/* Mobile Stacked Cards (no horizontal scroll) */}
        <div className="md:hidden divide-y divide-[#E6EBF1]">
          {team.map((member) => (
            <div key={member.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {member.avatar ? (
                    <img
                      src={member.avatar}
                      alt={member.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#0A1128] text-[#16C784] text-xs font-bold flex items-center justify-center shrink-0">
                      {member.initials}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#0A1128] truncate">{member.name}</p>
                    <p className="text-xs text-[#64748B] truncate">{member.email}</p>
                  </div>
                </div>
                {member.role !== 'Owner' && (
                  <button
                    type="button"
                    onClick={() => { if (window.confirm(`Remove ${member.name} from this workspace?`)) onRemove(member.id); }}
                    aria-label={`Remove ${member.name}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors min-h-[40px] min-w-[40px] inline-flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${ROLE_BADGE_STYLE[member.role]}`}
                >
                  {member.role}
                </span>
                {member.status === 'pending' ? (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                    Pending
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#E8F9F2] text-[#0F9D68] border border-[#16C784]/35 text-xs font-semibold">
                    Active
                  </span>
                )}
                {member.role !== 'Owner' && (
                  <select
                    value={member.role}
                    aria-label={`Change role for ${member.name}`}
                    onChange={(e) => onUpdateRole(member.id, e.target.value as TeamRole)}
                    className="ml-auto rounded-lg border border-[#E6EBF1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] min-h-[36px]"
                  >
                    {ROLES.filter((r) => r !== 'Owner').map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <p className="text-xs text-[#64748B]">
                <span className="font-medium text-[#475569]">Projects:</span>{' '}
                {member.projectsAccess.join(' · ')}
              </p>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E6EBF1] text-xs font-semibold text-[#64748B] text-left">
                <th className="px-6 py-3.5">Member</th>
                <th className="px-4 py-3.5">Role</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Projects</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EBF1]">
              {team.map((member) => (
                <tr key={member.id} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3 min-w-[200px]">
                      {member.avatar ? (
                        <img
                          src={member.avatar}
                          alt={member.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-[#0A1128] text-[#16C784] text-xs font-bold flex items-center justify-center shrink-0">
                          {member.initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0A1128] truncate">{member.name}</p>
                        <p className="text-xs text-[#64748B] truncate">{member.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${ROLE_BADGE_STYLE[member.role]}`}
                      >
                        {member.role}
                      </span>
                      {member.role !== 'Owner' && (
                        <select
                          value={member.role}
                          aria-label={`Change role for ${member.name}`}
                          onChange={(e) => onUpdateRole(member.id, e.target.value as TeamRole)}
                          className="rounded-lg border border-[#E6EBF1] bg-white px-2 py-1 text-[11px] font-medium text-[#64748B] min-h-[30px]"
                        >
                          {ROLES.filter((r) => r !== 'Owner').map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-4 text-xs whitespace-nowrap">
                    {member.status === 'pending' ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                        Pending
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#E8F9F2] text-[#0F9D68] border border-[#16C784]/35 font-semibold">
                        Active
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-4 text-xs text-[#475569] min-w-[160px]">
                    {member.projectsAccess.join(' · ')}
                  </td>
                  <td className="px-6 py-4 text-right">
                    {member.role !== 'Owner' && (
                      <button
                        type="button"
                        onClick={() => { if (window.confirm(`Remove ${member.name} from this workspace?`)) onRemove(member.id); }}
                        aria-label={`Remove ${member.name}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors min-h-[36px] min-w-[36px] inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Reference Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { role: 'Owner', desc: 'Billing, workspace deletion, full control.' },
          { role: 'Admin', desc: 'Manage members, integrations, and all queues.' },
          { role: 'Manager', desc: 'Create projects, approve inbox, schedule posts.' },
          { role: 'Editor', desc: 'Draft posts, edit captions, manage Drive sets.' },
          { role: 'Viewer', desc: 'Read-only access to calendar and analytics.' },
        ].map((item) => (
          <div key={item.role} className="card-surface p-4">
            <p className="text-xs font-bold text-[#0A1128]">{item.role}</p>
            <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>

      <Modal
        open={inviteOpen}
        onClose={() => {
          setError('');
          setInviteOpen(false);
        }}
        title="Invite Team Member"
        subtitle="New invites appear immediately in the table with Pending status."
      >
        <form onSubmit={submitInvite} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">
              Email address <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError('');
              }}
              placeholder="teammate@relayra.studio"
              className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm min-h-[44px]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">
              Display name (optional)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Auto-filled from email if left blank"
              className="w-full rounded-lg border border-[#E6EBF1] px-3.5 py-2.5 text-sm min-h-[44px]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0A1128] mb-1.5">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as TeamRole)}
              className="w-full rounded-lg border border-[#E6EBF1] bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
            >
              {ROLES.filter((r) => r !== 'Owner').map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0A1128] mb-2">Project access</label>
            <div className="flex flex-wrap gap-2">
              {['All projects', ...projects.map((p) => p.name)].map((label) => {
                const active = selectedProjects.includes(label);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      if (label === 'All projects') {
                        setSelectedProjects(['All projects']);
                      } else {
                        setSelectedProjects((prev) => {
                          const cleaned = prev.filter((x) => x !== 'All projects');
                          return cleaned.includes(label)
                            ? cleaned.filter((x) => x !== label)
                            : [...cleaned, label];
                        });
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors min-h-[36px] ${
                      active
                        ? 'bg-[#E8F9F2] border-[#16C784] text-[#0A1128]'
                        : 'bg-white border-[#E6EBF1] text-[#64748B]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          {error && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {error}
            </p>
          )}
          <div className="pt-4 border-t border-[#E6EBF1] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="px-4 py-2.5 rounded-lg border border-[#E6EBF1] text-sm font-medium min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#16C784] hover:bg-[#12B074] text-[#0A1128] text-sm font-semibold min-h-[44px]"
            >
              Send Invite
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
