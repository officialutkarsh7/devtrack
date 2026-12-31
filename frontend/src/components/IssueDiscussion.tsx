import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowRight, CirclePlus, History, MessageSquare, Pencil, RefreshCw, Send, Trash2 } from "lucide-react";
import { teamRequest } from "@/lib/team-api";
import type { Activity, CommentPage, Page } from "@/types/discussion";

function timestamp(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
function eventLabel(event: Activity) {
  switch (event.kind) {
    case "ISSUE_CREATED": return "created this issue";
    case "STATUS_CHANGED": return "changed status";
    case "PRIORITY_CHANGED": return "changed priority";
    case "ASSIGNEE_CHANGED": return "changed assignee";
    case "COMMENT_ADDED": return "added a comment";
    case "COMMENT_EDITED": return "edited a comment";
    case "COMMENT_DELETED": return "deleted a comment";
  }
}
const fieldClass = "w-full resize-y rounded-lg border border-white/10 bg-[#0d1014] px-3 py-2.5 text-sm text-zinc-100 outline-none focus:border-emerald-400 disabled:opacity-60";
const primary = "inline-flex items-center gap-2 rounded-lg bg-emerald-300 px-3 py-2 text-xs font-semibold text-[#102219] hover:bg-emerald-200 disabled:opacity-50";
const secondary = "rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-white/5 disabled:opacity-50";

export default function IssueDiscussion({ issueId }: { issueId: string }) {
  const path = "/issues/" + encodeURIComponent(issueId);
  const [tab, setTab] = useState<"comments" | "activity">("comments");
  const [comments, setComments] = useState<CommentPage | null>(null);
  const [activity, setActivity] = useState<Page<Activity> | null>(null);
  const [draft, setDraft] = useState("");
  const [edit, setEdit] = useState<{ id: string; body: string } | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const fetchDiscussion = useCallback((signal?: AbortSignal) => Promise.all([
    teamRequest<CommentPage>(path + "/comments", { signal }),
    teamRequest<Page<Activity>>(path + "/activity", { signal }),
  ]), [path]);
  async function refresh() {
    const [nextComments, nextActivity] = await fetchDiscussion();
    setComments(nextComments); setActivity(nextActivity);
  }
  useEffect(() => {
    const controller = new AbortController();
    fetchDiscussion(controller.signal).then(([nextComments, nextActivity]) => {
      if (!controller.signal.aborted) { setComments(nextComments); setActivity(nextActivity); }
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [fetchDiscussion]);

  async function reload() {
    setBusy(true); setError(""); setNotice("");
    try { await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to refresh discussion"); }
    finally { setBusy(false); }
  }
  async function mutate(method: "POST" | "PATCH" | "DELETE", commentId?: string, body?: string) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await teamRequest(path + "/comments" + (commentId ? "/" + encodeURIComponent(commentId) : ""), {
        method, ...(body !== undefined ? { body: JSON.stringify({ body }) } : {}),
      });
      if (method === "POST") setDraft("");
      setEdit(null); setRemoveId(null);
      setNotice(method === "POST" ? "Comment added." : method === "PATCH" ? "Comment updated." : "Comment deleted.");
      // Re-fetch permissions, comments and history after the confirmed mutation.
      try { await refresh(); }
      catch { setError("Comment saved, but refresh failed. Use Refresh to reload."); }
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save comment"); }
    finally { setBusy(false); }
  }
  async function loadMore() {
    setBusy(true); setError("");
    try {
      if (tab === "comments" && comments?.nextCursor) {
        const page = await teamRequest<CommentPage>(path + "/comments?before=" + encodeURIComponent(comments.nextCursor));
        setComments(current => current ? { ...page, items: [...current.items, ...page.items.filter(item => !current.items.some(old => old.id === item.id))] } : page);
      } else if (tab === "activity" && activity?.nextCursor) {
        const page = await teamRequest<Page<Activity>>(path + "/activity?before=" + encodeURIComponent(activity.nextCursor));
        setActivity(current => current ? { ...page, items: [...current.items, ...page.items.filter(item => !current.items.some(old => old.id === item.id))] } : page);
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load older entries"); }
    finally { setBusy(false); }
  }

  return (
    <section className="space-y-4 border-t border-white/10 pt-5" aria-label="Issue discussion and activity">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Discussion view" className="inline-flex rounded-lg border border-white/10 bg-[#0d1014] p-1">
          <button type="button" aria-pressed={tab === "comments"} onClick={() => setTab("comments")} className={`flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium ${tab === "comments" ? "bg-white/10 text-emerald-300" : "text-zinc-400"}`}><MessageSquare size={15} /> Comments</button>
          <button type="button" aria-pressed={tab === "activity"} onClick={() => setTab("activity")} className={`flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium ${tab === "activity" ? "bg-white/10 text-emerald-300" : "text-zinc-400"}`}><History size={15} /> Activity</button>
        </div>
        <button type="button" aria-label="Refresh discussion" disabled={busy} onClick={() => void reload()} className={secondary}><RefreshCw size={15} /></button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-400/10 p-3 text-xs text-red-300">{error}</p>}
      {notice && <p role="status" className="text-xs text-emerald-300">{notice}</p>}
      {(!comments || !activity) && !error && <p role="status" className="text-sm text-zinc-400">Loading discussion…</p>}
      {tab === "comments" && comments && <>
        {comments.canComment ? <div className="space-y-2 rounded-xl border border-white/10 p-3">
          <label htmlFor="new-comment" className="text-xs font-medium text-zinc-300">Add a comment</label>
          <textarea id="new-comment" rows={3} value={draft} maxLength={2000} disabled={busy} onChange={e => setDraft(e.target.value)} className={fieldClass} placeholder="Share an update or ask a question…" />
          <div className="flex items-center justify-between gap-2"><span className="text-xs tabular-nums text-zinc-500">{draft.length}/2000</span><button type="button" disabled={busy || !draft.trim()} onClick={() => void mutate("POST", undefined, draft.trim())} className={primary}><Send size={14} /> Post comment</button></div>
        </div> : <p className="text-xs text-zinc-500">Read-only discussion.</p>}
        {comments.items.length === 0 && <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-zinc-500">No comments yet.</p>}
        <div className="space-y-3">
          {comments.items.map(comment => <article key={comment.id} className="rounded-xl border border-white/8 bg-[#10151b] p-4">
            <header className="flex items-start gap-2">
              <div className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-400/10 text-xs font-semibold text-emerald-300">{comment.authorName.slice(0,2).toUpperCase()}</div>
              <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{comment.authorName}</p><p className="text-[11px] text-zinc-500"><time dateTime={comment.createdAt}>{timestamp(comment.createdAt)}</time>{comment.updatedAt !== comment.createdAt && " · edited"}</p></div>
              {comment.canEdit && <button type="button" disabled={busy} aria-label={`Edit comment by ${comment.authorName}`} onClick={() => { setEdit({ id: comment.id, body: comment.body }); setRemoveId(null); }} className="rounded p-1.5 text-zinc-400 hover:text-emerald-300"><Pencil size={15} /></button>}
              {comment.canDelete && <button type="button" disabled={busy} aria-label={`Delete comment by ${comment.authorName}`} onClick={() => { setRemoveId(comment.id); setEdit(null); }} className="rounded p-1.5 text-zinc-400 hover:text-red-300"><Trash2 size={15} /></button>}
            </header>
            {edit?.id === comment.id ? <div className="mt-3 space-y-2">
              <textarea aria-label="Edit comment text" rows={3} maxLength={2000} value={edit.body} disabled={busy} onChange={e => setEdit({ ...edit, body: e.target.value })} className={fieldClass} />
              <div className="flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setEdit(null)} className={secondary}>Cancel</button><button type="button" disabled={busy || !edit.body.trim()} onClick={() => void mutate("PATCH", comment.id, edit.body.trim())} className={primary}>Save comment</button></div>
            </div> : <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-300">{comment.body}</p>}
            {removeId === comment.id && <div className="mt-3 flex flex-wrap items-center justify-end gap-2 text-xs text-red-300">Delete this comment permanently?<button type="button" disabled={busy} onClick={() => setRemoveId(null)} className={secondary}>Cancel</button><button type="button" disabled={busy} onClick={() => void mutate("DELETE", comment.id)} className="rounded-lg bg-red-500 px-3 py-2 text-xs font-semibold text-white">Confirm delete</button></div>}
          </article>)}
        </div>
      </>}
      {tab === "activity" && activity && <div>
        {!activity.items.length && <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-zinc-500">No activity recorded yet. History starts when this feature is enabled.</p>}
        <ol className="space-y-3">
          {activity.items.map(event => <li key={event.id} className="flex gap-3 rounded-lg border border-white/8 p-3">
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-white/5 text-emerald-300">{event.kind === "ISSUE_CREATED" ? <CirclePlus size={16} /> : event.kind.startsWith("COMMENT") ? <MessageSquare size={16} /> : <History size={16} />}</div>
            <div className="min-w-0 flex-1"><p className="break-words text-sm text-zinc-300"><strong className="font-semibold text-zinc-100">{event.actorName}</strong> {eventLabel(event)}</p>
              {["STATUS_CHANGED","ASSIGNEE_CHANGED","PRIORITY_CHANGED"].includes(event.kind) && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs"><span className="break-all rounded bg-white/5 px-2 py-1 text-zinc-400">{event.fromValue ?? "Unassigned"}</span><ArrowRight size={14} className="text-zinc-500" /><span className="break-all rounded bg-emerald-400/10 px-2 py-1 text-emerald-300">{event.toValue ?? "Unassigned"}</span></div>}
              <time className="mt-1 block text-[11px] text-zinc-500" dateTime={event.createdAt}>{timestamp(event.createdAt)}</time>
            </div>
          </li>)}
        </ol>
      </div>}
      {(tab === "comments" ? comments?.nextCursor : activity?.nextCursor) && <button type="button" disabled={busy} onClick={() => void loadMore()} className={secondary + " flex w-full items-center justify-center gap-2"}><ArrowDown size={14} /> Load older {tab === "comments" ? "comments" : "activity"}</button>}
    </section>
  );
}
