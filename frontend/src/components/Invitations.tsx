import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import type { Invitation } from "@/types/team";
import { teamRequest } from "@/lib/team-api";

export default function Invitations({ onChanged }: { onChanged: () => Promise<void> }) {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    teamRequest<Invitation[]>("/invitations", { signal: c.signal }).then(setInvitations).catch(err => {
      if (!c.signal.aborted) setError(err.message);
    });
    return () => c.abort();
  }, []);
  async function respond(id: string, accept: boolean) {
    setBusy(id); setError("");
    try {
      await teamRequest("/invitations/" + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify({ accept }) });
      setInvitations(current => current.filter(i => i.projectId !== id));
      await onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to respond"); }
    finally { setBusy(null); }
  }
  return (
    <section id="invitations" className="mt-9 scroll-mt-6 rounded-2xl border border-white/8 bg-[#141a21] p-5">
      <h3 className="flex items-center gap-2 text-lg font-semibold"><Mail size={19} className="text-emerald-300" /> Invitations <span className="rounded-md bg-white/5 px-2 py-1 text-xs text-zinc-400">{invitations.length}</span></h3>
      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
      {!invitations.length && !error && <p className="mt-3 text-sm text-zinc-500">No pending project invitations.</p>}
      {invitations.map(invite => <div key={invite.projectId} className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-white/8 p-4">
        <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{invite.project.name} ({invite.project.key})</p><p className="mt-1 text-xs text-zinc-400">{invite.project.owner?.name ?? "Workspace admin"} invited you as {invite.role === "CONTRIBUTOR" ? "Contributor" : "Viewer"}.</p></div>
        <button type="button" disabled={busy !== null} onClick={() => void respond(invite.projectId, false)} className="rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 disabled:opacity-50">Decline</button>
        <button type="button" disabled={busy !== null} onClick={() => void respond(invite.projectId, true)} className="rounded-lg bg-emerald-300 px-3 py-2 text-sm font-semibold text-[#102219] disabled:opacity-50">Accept</button>
      </div>)}
    </section>
  );
}
