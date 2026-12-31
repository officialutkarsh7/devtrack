import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, X } from "lucide-react";
import { issuePriorities, issueStatuses, type IssueAction, type IssueDraft, type IssuePriority, type IssueStatus } from "@/types/issue";
import IssueDiscussion from "@/components/IssueDiscussion";
import { teamRequest } from "@/lib/team-api";
import type { Team, TeamMember } from "@/types/team";
import type { Project } from "@/types/project";

const inputClass = "w-full rounded-lg border border-white/10 bg-[#0d1014] px-3 py-2.5 text-sm text-zinc-100 outline-none focus:border-emerald-400 disabled:opacity-60";

type Props = {
  action: IssueAction;
  projects: Project[];
  onDismiss: () => void;
  onSubmit: (draft: IssueDraft) => Promise<void>;
};

export default function IssueDialog({ action, projects, onDismiss, onSubmit }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const issue = action.kind === "create" ? undefined : action.issue;
  const managed = projects.filter((project) => project.canManageIssues);
  const deleting = action.kind === "delete";
  const viewing = action.kind === "view";
  const initialProject = action.kind === "create" && managed.some((project) => project.id === action.projectId)
    ? action.projectId : managed[0]?.id;
  const [draft, setDraft] = useState<IssueDraft>({
    projectId: issue?.projectId ?? initialProject ?? "",
    title: issue?.title ?? "",
    description: issue?.description ?? "",
    status: (Object.keys(issueStatuses) as IssueStatus[]).find((key) => issueStatuses[key] === issue?.status) ?? "TODO",
    priority: (Object.keys(issuePriorities) as IssuePriority[]).find((key) => issuePriorities[key] === issue?.priority) ?? "MEDIUM",
    assigneeId: issue?.assigneeId ?? (issue?.assignee ? "__legacy" : ""),
    dueDate: issue?.dueDate ?? "",
  });
  const [assignees, setAssignees] = useState<TeamMember[]>([]);
  const [rosterState, setRosterState] = useState<{ projectId: string; error: string }>({ projectId: "", error: "" });
  const rosterReady = rosterState.projectId === draft.projectId && !rosterState.error;
  useEffect(() => {
    if (!draft.projectId || deleting || viewing) return;
    const c = new AbortController();
    teamRequest<Team>("/projects/" + encodeURIComponent(draft.projectId) + "/team", { signal: c.signal })
      .then(team => {
        if (c.signal.aborted) return;
        setAssignees(team.members.filter(m => m.status === "ACTIVE" && (m.role === "OWNER" || m.role === "CONTRIBUTOR")));
        setRosterState({ projectId: draft.projectId, error: "" });
      })
      .catch(err => {
        if (!c.signal.aborted) setRosterState({ projectId: draft.projectId, error: err.message });
      });
    return () => c.abort();
  }, [draft.projectId, deleting, viewing]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const title = deleting ? "Delete issue?" : viewing ? "Issue details" : issue ? "Edit issue" : "Create issue";

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || viewing || (!deleting && !rosterReady)) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit(draft);
      onDismiss();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="issue-dialog-title" onCancel={(event) => {
      event.preventDefault();
      if (!busy) onDismiss();
    }} className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#141a21] p-0 text-zinc-100 shadow-2xl backdrop:bg-black/70">
      <form onSubmit={submit} aria-busy={busy}>
        <div className="flex items-start justify-between gap-4 border-b border-white/8 p-5 sm:p-6">
          <div>
            <h2 id="issue-dialog-title" className="text-xl font-semibold">{title}</h2>
            {issue && <p className="mt-1 font-mono text-xs text-emerald-300">{issue.id} · {issue.project}</p>}
          </div>
          <button type="button" aria-label="Close issue dialog" onClick={onDismiss} disabled={busy}
            className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white disabled:opacity-50"><X size={20} /></button>
        </div>
        <div className="space-y-4 p-5 sm:p-6">
          {deleting ? (
            <div className="flex gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200">
              <AlertTriangle size={21} className="shrink-0" />
              <p>Permanently delete <strong>{issue?.id} · {issue?.title}</strong>? This cannot be undone.</p>
            </div>
          ) : viewing ? (
            <div className="space-y-5">
              <h3 className="break-words text-xl font-semibold">{issue?.title}</h3>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-300">{issue?.description || "No description provided."}</p>
              <dl className="grid grid-cols-2 gap-4 rounded-xl border border-white/8 p-4 text-sm">
                {[
                  ["Status", issue?.status], ["Priority", issue?.priority],
                  ["Assignee", issue?.assignee || "Unassigned"], ["Due date", issue?.dueDate || "No due date"],
                ].map(([label, value]) => <div key={label}><dt className="text-xs text-zinc-500">{label}</dt><dd className="mt-1 break-words text-zinc-100">{value}</dd></div>)}
              </dl>
              {issue && <IssueDiscussion key={issue.recordId} issueId={issue.recordId} />}
            </div>
          ) : (
            <fieldset disabled={busy} className="space-y-4">
              {!issue && <div>
                <label htmlFor="issue-project" className="mb-1.5 block text-sm font-medium">Project</label>
                <select id="issue-project" required value={draft.projectId} className={inputClass}
                  onChange={(e) => setDraft({ ...draft, projectId: e.target.value, assigneeId: "" })}>
                  <option value="" disabled>Select a project</option>
                  {managed.map((project) => <option key={project.id} value={project.id}>{project.name} ({project.key})</option>)}
                </select>
                {!managed.length && <p className="mt-1 text-xs text-amber-300">Create a project or accept a contributor invitation.</p>}
              </div>}
              <div>
                <label htmlFor="issue-title" className="mb-1.5 block text-sm font-medium">Issue title</label>
                <input id="issue-title" value={draft.title} minLength={2} maxLength={150} required
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={inputClass}
                  placeholder="e.g. Fix dashboard loading" />
              </div>
              <div>
                <label htmlFor="issue-description" className="mb-1.5 block text-sm font-medium">Description (optional)</label>
                <textarea id="issue-description" rows={3} maxLength={2000} value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })} className={inputClass}
                  placeholder="Describe the task or bug" />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="issue-status" className="mb-1.5 block text-sm font-medium">Status</label>
                  <select id="issue-status" value={draft.status} className={inputClass}
                    onChange={(e) => setDraft({ ...draft, status: e.target.value as IssueStatus })}>
                    {Object.entries(issueStatuses).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="issue-priority" className="mb-1.5 block text-sm font-medium">Priority</label>
                  <select id="issue-priority" value={draft.priority} className={inputClass}
                    onChange={(e) => setDraft({ ...draft, priority: e.target.value as IssuePriority })}>
                    {Object.entries(issuePriorities).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="issue-assignee" className="mb-1.5 block text-sm font-medium">Assignee (optional)</label>
                  <select id="issue-assignee" value={draft.assigneeId} disabled={!rosterReady}
                    onChange={(e) => setDraft({ ...draft, assigneeId: e.target.value })} className={inputClass}>
                    <option value="">Unassigned</option>
                    {draft.assigneeId === "__legacy" && <option value="__legacy">Keep legacy: {issue?.assignee}</option>}
                    {rosterReady && assignees.map(member => <option key={member.userId} value={member.userId}>{member.name}</option>)}
                  </select>
                  {!rosterReady && <p className="mt-1 text-xs text-zinc-400">{rosterState.projectId === draft.projectId && rosterState.error ? rosterState.error : "Loading project members…"}</p>}
                </div>
                <div>
                  <label htmlFor="issue-date" className="mb-1.5 block text-sm font-medium">Due date (optional)</label>
                  <input id="issue-date" type="date" min="0001-01-01" max="9999-12-31" value={draft.dueDate}
                    onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })} className={inputClass} />
                </div>
              </div>
            </fieldset>
          )}
          {error && <p role="alert" className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-white/8 p-5 sm:p-6">
          <button type="button" onClick={onDismiss} disabled={busy}
            className="rounded-lg border border-white/10 px-4 py-2.5 text-sm text-zinc-300 hover:bg-white/5 disabled:opacity-50">
            {viewing ? "Close" : "Cancel"}
          </button>
          {!viewing && <button type="submit" disabled={busy || (!deleting && (!draft.projectId || !rosterReady))}
            className={`rounded-lg px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${deleting ? "bg-red-500 text-white hover:bg-red-400" : "bg-emerald-300 text-[#102219] hover:bg-emerald-200"}`}>
            {busy ? "Please wait..." : deleting ? "Delete issue" : issue ? "Save changes" : "Create issue"}
          </button>}
        </div>
      </form>
    </dialog>
  );
}
