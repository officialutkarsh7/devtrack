import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, X } from "lucide-react";
import type { ProjectAction, ProjectDraft } from "@/types/project";

type Props = {
  action: ProjectAction;
  onDismiss: () => void;
  onSubmit: (draft: ProjectDraft) => Promise<void>;
};

const inputClass =
  "w-full rounded-lg border border-white/10 bg-[#0d1014] px-3 py-2.5 text-sm text-zinc-100 outline-none focus:border-emerald-400 disabled:opacity-60";

export default function ProjectDialog({ action, onDismiss, onSubmit }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const project = action.kind === "create" ? undefined : action.project;
  const deleting = action.kind === "delete";
  const [draft, setDraft] = useState<ProjectDraft>({
    name: project?.name ?? "",
    key: project?.key ?? "",
    color: project?.color ?? "#6ee7b7",
    description: project?.description ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const title = deleting ? "Delete project?" : project ? "Edit project" : "Create project";

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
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
    <dialog
      ref={dialog}
      aria-labelledby="project-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onDismiss();
      }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#141a21] p-0 text-zinc-100 shadow-2xl backdrop:bg-black/70"
    >
      <form onSubmit={submit} aria-busy={busy}>
        <div className="flex items-start justify-between gap-4 border-b border-white/8 p-5 sm:p-6">
          <div>
            <h2 id="project-dialog-title" className="text-xl font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-zinc-400">
              {deleting ? "This action cannot be undone." : "Manage your workspace project details."}
            </p>
          </div>
          <button type="button" aria-label="Close dialog" onClick={onDismiss} disabled={busy}
            className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white disabled:opacity-50">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          {deleting ? (
            <div className="flex gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200">
              <AlertTriangle size={21} className="shrink-0" />
              <p>Delete <strong>{project?.name}</strong> ({project?.key})? Projects with existing issues cannot be deleted.</p>
            </div>
          ) : (
            <fieldset disabled={busy} className="space-y-4">
              <div>
                <label htmlFor="project-name" className="mb-1.5 block text-sm font-medium">Project name</label>
                <input id="project-name" value={draft.name} minLength={2} maxLength={100} required
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputClass}
                  placeholder="e.g. Customer portal" />
              </div>
              <div>
                <label htmlFor="project-key" className="mb-1.5 block text-sm font-medium">Project key</label>
                <input id="project-key" value={draft.key} required={!project} readOnly={!!project}
                  minLength={2} maxLength={10} pattern="[A-Z][A-Z0-9]{1,9}"
                  onChange={(e) => setDraft({ ...draft, key: e.target.value.toUpperCase() })}
                  className={inputClass} placeholder="e.g. PORTAL" aria-describedby="project-key-help" />
                <p id="project-key-help" className="mt-1.5 text-xs text-zinc-400">
                  {project ? "The key stays fixed to preserve issue identifiers." : "2–10 letters or digits, starting with a letter. Cannot be changed later."}
                </p>
              </div>
              <div>
                <label htmlFor="project-description" className="mb-1.5 block text-sm font-medium">Description (optional)</label>
                <textarea id="project-description" rows={3} maxLength={500} value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className={inputClass} placeholder="What is this project about?" />
                <p className="mt-1 text-right text-xs text-zinc-500">{draft.description.length}/500</p>
              </div>
              <div>
                <label htmlFor="project-color" className="mb-1.5 block text-sm font-medium">Project color</label>
                <div className="flex items-center gap-3">
                  <input id="project-color" type="color" value={draft.color}
                    onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                    className="h-10 w-14 cursor-pointer rounded-lg border border-white/10 bg-[#0d1014] p-1" />
                  <span className="font-mono text-sm text-zinc-400">{draft.color.toUpperCase()}</span>
                </div>
              </div>
            </fieldset>
          )}
          {error && <p role="alert" className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-white/8 p-5 sm:p-6">
          <button type="button" onClick={onDismiss} disabled={busy}
            className="rounded-lg border border-white/10 px-4 py-2.5 text-sm text-zinc-300 hover:bg-white/5 disabled:opacity-50">
            Cancel
          </button>
          <button type="submit" disabled={busy}
            className={`rounded-lg px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${deleting ? "bg-red-500 text-white hover:bg-red-400" : "bg-emerald-300 text-[#102219] hover:bg-emerald-200"}`}>
            {busy ? "Please wait..." : deleting ? "Delete project" : project ? "Save changes" : "Create project"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
