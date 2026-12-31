import { useEffect, useRef, useState, type FormEvent } from "react";
import { X, UsersRound, UserPlus, Trash2 } from "lucide-react";
import type { Project } from "@/types/project";
import type { Team, TeamRole } from "@/types/team";
import { teamRequest } from "@/lib/team-api";

const selectClass = "rounded-lg border border-white/10 bg-[#0d1014] px-3 py-2.5 text-sm text-zinc-100 focus:border-emerald-400";
export default function TeamDialog({ project, onClose, onChanged }: {
  project: Project; onClose: () => void; onChanged: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamRole>("CONTRIBUTOR");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [removeId, setRemoveId] = useState<string | null>(null);
  const path = "/projects/" + encodeURIComponent(project.id) + "/team";
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    teamRequest<Team>(path, { signal: controller.signal }).then(setTeam).catch(err => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, [path]);
  async function mutate(url: string, method: string, body?: object) {
    setBusy(true); setError(""); setNotice("");
    try {
      await teamRequest(url, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
      setTeam(await teamRequest<Team>(path));
      await onChanged();
      setNotice(method === "POST" ? "Invitation sent in DevTrack." : "Team updated.");
      setRemoveId(null);
      if (method === "POST") setEmail("");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to update team"); }
    finally { setBusy(false); }
  }
  function invite(event: FormEvent) {
    event.preventDefault();
    if (!busy) void mutate(path, "POST", { email, role });
  }
  return (
    <dialog ref={dialog} aria-labelledby="team-title" onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#141a21] text-zinc-100 shadow-2xl backdrop:bg-black/70">
      <header className="flex items-start justify-between border-b border-white/8 p-6">
        <div><h2 id="team-title" className="flex items-center gap-2 text-xl font-semibold"><UsersRound size={21} className="text-emerald-300" /> Project team</h2><p className="mt-1 text-sm text-zinc-400">{project.name} · {project.key}</p></div>
        <button type="button" aria-label="Close team" disabled={busy} onClick={onClose} className="rounded-lg p-2 text-zinc-400 hover:bg-white/5"><X size={20} /></button>
      </header>
      <div className="space-y-5 p-6">
        {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
        {notice && <p role="status" className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-300">{notice}</p>}
        {!team && !error && <p role="status" className="text-sm text-zinc-400">Loading team…</p>}
        {team?.canManage && <form onSubmit={invite} className="space-y-3 rounded-xl border border-white/10 p-4">
          <h3 className="text-sm font-semibold">Invite a registered user</h3>
          <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
            <label className="min-w-44 flex-1 text-xs text-zinc-400">Email<input type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} className={selectClass + " mt-1 block w-full"} placeholder="teammate@example.com" /></label>
            <label className="text-xs text-zinc-400">Role<select value={role} onChange={e => setRole(e.target.value as TeamRole)} className={selectClass + " mt-1 block"}><option value="CONTRIBUTOR">Contributor</option><option value="VIEWER">Viewer</option></select></label>
            <button type="submit" className="flex items-center gap-2 rounded-lg bg-emerald-300 px-4 py-2.5 text-sm font-semibold text-[#102219] disabled:opacity-50"><UserPlus size={16} /> Invite</button>
          </fieldset>
          <p className="text-xs text-zinc-500">Contributors manage issues; viewers can read. Invitations appear in the recipient&apos;s DevTrack dashboard.</p>
        </form>}
        {team && <div className="divide-y divide-white/8">
          <h3 className="pb-3 text-sm font-semibold">Members ({team.members.length})</h3>
          {team.members.map(member => <div key={member.userId} className="flex flex-wrap items-center gap-3 py-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-400/10 text-sm font-semibold text-emerald-300">{member.name.slice(0, 2).toUpperCase()}</div>
            <div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{member.name}</p>{member.email && <p className="break-all text-xs text-zinc-500">{member.email}</p>}</div>
            {member.status === "INVITED" && <span className="rounded-md bg-amber-400/10 px-2 py-1 text-xs text-amber-300">Pending</span>}
            {team.canManage && member.role !== "OWNER" ? <>
              <select aria-label={`Role for ${member.name}`} disabled={busy} value={member.role} onChange={e => void mutate(path + "/" + encodeURIComponent(member.userId), "PATCH", { role: e.target.value })} className={selectClass}><option value="CONTRIBUTOR">Contributor</option><option value="VIEWER">Viewer</option></select>
              <button type="button" aria-label={`Remove ${member.name}`} disabled={busy} onClick={() => setRemoveId(member.userId)} className="rounded-lg p-2 text-red-300 hover:bg-red-400/10"><Trash2 size={16} /></button>
              {removeId === member.userId && <div className="flex w-full items-center justify-end gap-3 text-xs text-zinc-400">Remove this user and clear their assignments?<button type="button" disabled={busy} onClick={() => setRemoveId(null)}>Cancel</button><button type="button" disabled={busy} onClick={() => void mutate(path + "/" + encodeURIComponent(member.userId), "DELETE")} className="rounded bg-red-500 px-3 py-2 text-white">Remove</button></div>}
            </> : <span className="rounded-md bg-white/5 px-2.5 py-1 text-xs text-zinc-300">{member.role === "OWNER" ? "Owner" : member.role === "CONTRIBUTOR" ? "Contributor" : "Viewer"}</span>}
          </div>)}
          {!team.members.length && <p className="py-4 text-sm text-zinc-500">No team members yet.</p>}
        </div>}
      </div>
    </dialog>
  );
}
