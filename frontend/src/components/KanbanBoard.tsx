import { useRef, useState, type DragEvent } from "react";
import { CalendarDays, GripVertical, UserRound } from "lucide-react";
import { issueStatuses, type Issue, type IssueStatus } from "@/types/issue";

const columns = [
  { key: "TODO", color: "bg-zinc-400" },
  { key: "IN_PROGRESS", color: "bg-blue-400" },
  { key: "IN_REVIEW", color: "bg-amber-400" },
  { key: "DONE", color: "bg-emerald-400" },
] as const;

const priorityColors = {
  Low: "text-zinc-400",
  Medium: "text-amber-300",
  High: "text-orange-300",
  Critical: "text-rose-300",
};

type Props = {
  issues: Issue[];
  pendingIds: ReadonlySet<string>;
  onMove: (issue: Issue, status: IssueStatus) => Promise<void>;
  onView: (issue: Issue) => void;
};

export default function KanbanBoard({ issues, pendingIds, onMove, onView }: Props) {
  const draggedId = useRef<string | null>(null);
  const [target, setTarget] = useState<IssueStatus | null>(null);

  function clearDrag() {
    draggedId.current = null;
    setTarget(null);
  }

  function getMovableIssue(status: IssueStatus) {
    return issues.find((issue) => issue.recordId === draggedId.current &&
      issue.canManage && !pendingIds.has(issue.recordId) &&
      issue.status !== issueStatuses[status]);
  }

  function startDrag(event: DragEvent<HTMLElement>, issue: Issue) {
    if (!issue.canManage || pendingIds.has(issue.recordId)) {
      event.preventDefault();
      return;
    }
    draggedId.current = issue.recordId;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", issue.recordId);
  }

  function drop(event: DragEvent<HTMLElement>, status: IssueStatus) {
    event.preventDefault();
    const issue = getMovableIssue(status);
    clearDrag();
    if (issue && event.dataTransfer.getData("text/plain") === issue.recordId) {
      void onMove(issue, status);
    }
  }

  return (
    <div className="px-5 pb-2">
      <p className="mb-4 text-xs text-zinc-400">
        Drag an editable issue to another column, or use its status selector.
      </p>
      <div className="overflow-x-auto pb-3">
        <div className="grid min-w-[1040px] grid-cols-4 items-stretch gap-3">
          {columns.map(({ key, color }) => {
            const items = issues.filter((issue) => issue.status === issueStatuses[key]);
            return (
              <section key={key} aria-label={issueStatuses[key]} data-status={key}
                onDragOver={(event) => {
                  if (!getMovableIssue(key)) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  setTarget(key);
                }}
                onDragLeave={(event) => {
                  if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
                  setTarget((current) => current === key ? null : current);
                }}
                onDrop={(event) => drop(event, key)}
                className={`min-h-80 rounded-xl border p-3 transition-colors ${target === key ? "border-emerald-400 bg-emerald-400/10" : "border-white/8 bg-[#0d1014]"}`}>
                <header className="mb-4 flex items-center gap-2 px-1 py-1">
                  <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
                  <h4 className="text-sm font-semibold">{issueStatuses[key]}</h4>
                  <span className="ml-auto rounded-md bg-white/5 px-2 py-0.5 text-xs tabular-nums text-zinc-400">{items.length}</span>
                </header>
                <div className="space-y-3">
                  {items.map((issue) => {
                    const pending = pendingIds.has(issue.recordId);
                    return (
                      <article key={issue.recordId} data-issue-id={issue.recordId}
                        draggable={issue.canManage && !pending}
                        onDragStart={(event) => startDrag(event, issue)}
                        onDragEnd={clearDrag}
                        aria-busy={pending}
                        className={`rounded-xl border border-white/8 bg-[#171d25] p-3 shadow-sm transition ${issue.canManage && !pending ? "cursor-grab hover:border-white/20 active:cursor-grabbing" : ""} ${pending ? "opacity-60" : ""}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs text-zinc-400">{issue.id}</span>
                          {issue.canManage && !pending && <GripVertical size={16} aria-hidden="true" className="text-zinc-500" />}
                        </div>
                        <button type="button" draggable={false} disabled={pending}
                          onClick={() => onView(issue)}
                          className="mt-2 block w-full break-words text-left text-sm font-semibold leading-5 hover:text-emerald-300 disabled:opacity-60">
                          {issue.title}
                        </button>
                        <p className="mt-1 break-words text-xs text-zinc-500">{issue.project}</p>
                        <span className={`mt-3 inline-flex rounded-md bg-white/5 px-2 py-1 text-xs font-medium ${priorityColors[issue.priority]}`}>{issue.priority}</span>
                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/8 pt-3 text-xs text-zinc-400">
                          <span className="flex min-w-0 items-center gap-1.5"><UserRound size={13} className="shrink-0" /><span className="break-all">{issue.assignee || "Unassigned"}</span></span>
                          {issue.dueDate && <span className="flex items-center gap-1.5"><CalendarDays size={13} />{issue.dueDate}</span>}
                        </div>
                        {issue.canManage ? (
                          <select aria-label={`Move ${issue.id} to status`} disabled={pending}
                            value={key}
                            onChange={(event) => void onMove(issue, event.target.value as IssueStatus)}
                            className="mt-3 w-full rounded-lg border border-white/10 bg-[#0d1014] px-2 py-2 text-xs text-zinc-300 focus:border-emerald-400 disabled:opacity-60">
                            {columns.map(({ key: option }) => <option key={option} value={option}>{issueStatuses[option]}</option>)}
                          </select>
                        ) : <p className="mt-3 text-xs text-zinc-500">Read only</p>}
                        {pending && <p role="status" className="mt-1 text-xs text-emerald-300">Saving status…</p>}
                      </article>
                    );
                  })}
                  {items.length === 0 && <p className="rounded-lg border border-dashed border-white/10 p-5 text-center text-xs text-zinc-500">{target === key ? "Drop issue here" : "No issues"}</p>}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
