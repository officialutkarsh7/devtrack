"use client";

import { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  FolderKanban,
  ListChecks,
  Columns3,
  UsersRound,
  UserRound,
  Mail,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Layers3,
  CircleCheck,
  Clock3,
  ArrowUpRight,
  Bug,
  Plus,
  Pencil,
  Trash2,
  X,
} from "lucide-react";

import ProjectDialog from "@/components/ProjectDialog";
import type { Project, ProjectAction, ProjectDraft } from "@/types/project";

import IssueDialog from "@/components/IssueDialog";
import KanbanBoard from "@/components/KanbanBoard";
import TeamDialog from "@/components/TeamDialog";
import Invitations from "@/components/Invitations";
import { teamRequest } from "@/lib/team-api";
import { issuePriorities, issueStatuses, type IssueStatus, type Issue, type IssueAction, type IssueDraft } from "@/types/issue";

import { filterIssues, localDate, type AssigneeFilter, type DueFilter, type IssueSort } from "@/lib/issue-filters";

type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "MEMBER";
};

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

const statuses = ["All", "To Do", "In Progress", "In Review", "Done"];

const statusColors: Record<string, string> = {
  "To Do": "bg-zinc-800 text-zinc-300",
  "In Progress": "bg-blue-500/15 text-blue-300",
  "In Review": "bg-amber-500/15 text-amber-300",
  Done: "bg-emerald-500/15 text-emerald-300",
};

const navigation = [
  { name: "Overview", href: "#overview", icon: LayoutDashboard },
  { name: "Projects", href: "#projects", icon: FolderKanban },
  { name: "Issues", href: "#issues", icon: ListChecks },
  { name: "My Issues", href: "#issues", icon: UserRound },
  { name: "Board", href: "#issues", icon: Columns3 },
  { name: "Invitations", href: "#invitations", icon: Mail },
];

export default function Dashboard() {
  const [collapsed, setCollapsed] = useState(false);
  const [active, setActive] = useState("Overview");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [projects, setProjects] = useState<Project[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [teamProject, setTeamProject] = useState<Project | null>(null);
  const [projectAction, setProjectAction] = useState<ProjectAction | null>(null);
  const [projectFilter, setProjectFilter] = useState("");
  const [notice, setNotice] = useState("");
  const [issueAction, setIssueAction] = useState<IssueAction | null>(null);
  const [issueNotice, setIssueNotice] = useState("");
  const [priority, setPriority] = useState("All");
  const [assignee, setAssignee] = useState<AssigneeFilter>("all");
  const [due, setDue] = useState<DueFilter>("all");
  const [sort, setSort] = useState<IssueSort>("default");

  function resetFilters() {
    setSearch(""); setStatus("All"); setPriority("All"); setProjectFilter("");
    setAssignee("all"); setDue("all"); setSort("default");
  }
  const [issueView, setIssueView] = useState<"table" | "board">("table");
  const [issueMoveError, setIssueMoveError] = useState("");
  const moveLocks = useRef(new Set<string>());
  const [movingIssueIds, setMovingIssueIds] = useState<ReadonlySet<string>>(new Set());

  function switchIssueView(view: "table" | "board") {
    setIssueView(view);
    setActive(view === "board" ? "Board" : assignee === "mine" ? "My Issues" : "Issues");
    if (view === "board") setStatus("All");
  }

  useEffect(() => {
    const controller = new AbortController();

    const fetchDashboardData = async () => {
      try {
        const [projectsRes, issuesRes, userRes] = await Promise.all([
          fetch(`${API_URL}/projects`, {
            signal: controller.signal,
            credentials: "include",
          }),
          fetch(`${API_URL}/issues`, {
            signal: controller.signal,
            credentials: "include",
          }),
          fetch(`${API_URL}/auth/me`, {
            signal: controller.signal,
            credentials: "include",
          }),
        ]);

        if (
          projectsRes.status === 401 ||
          issuesRes.status === 401 ||
          userRes.status === 401
        ) {
          window.location.replace("/login");
          return;
        }

        if (!projectsRes.ok || !issuesRes.ok || !userRes.ok) {
          throw new Error("Failed to fetch dashboard data");
        }

        const [projectsData, issuesData, userData] = await Promise.all([
          projectsRes.json(),
          issuesRes.json(),
          userRes.json(),
        ]);

        if (controller.signal.aborted) return;

        setProjects(projectsData.data);
        setIssues(issuesData.data);
        setUser(userData.data);
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(err instanceof Error ? err.message : "Something went wrong");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchDashboardData();

    return () => controller.abort();
  }, []);

  async function refreshWorkspace() {
    const [nextProjects, nextIssues] = await Promise.all([teamRequest<Project[]>("/projects"), teamRequest<Issue[]>("/issues")]);
    setProjects(nextProjects); setIssues(nextIssues);
    setProjectFilter(current => nextProjects.some(project => project.id === current) ? current : "");
  }

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError("");

    try {
      const response = await fetch(`${API_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok && response.status !== 401) {
        throw new Error("Logout failed");
      }

      window.location.replace("/login");
    } catch {
      setLogoutError("Unable to sign out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  async function handleProjectAction(draft: ProjectDraft) {
    if (!projectAction) return;
    const action = projectAction;
    const creating = action.kind === "create";
    const deleting = action.kind === "delete";
    const path = creating ? "/projects" : `/projects/${encodeURIComponent(action.project.id)}`;
    const body = creating
      ? draft
      : { name: draft.name, description: draft.description, color: draft.color };

    const response = await fetch(`${API_URL}${path}`, {
      method: creating ? "POST" : deleting ? "DELETE" : "PATCH",
      credentials: "include",
      ...(deleting ? {} : {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });

    if (response.status === 401) {
      window.location.replace("/login");
      throw new Error("Your session has expired.");
    }

    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Unable to save project");

    if (deleting) {
      setProjects((current) => current.filter((item) => item.id !== action.project.id));
      if (projectFilter === action.project.id) setProjectFilter("");
      setNotice("Project deleted.");
    } else {
      const saved: Project = result.data;
      setProjects((current) => creating
        ? [...current, saved]
        : current.map((item) => item.id === saved.id ? saved : item));
      if (!creating) {
        setIssues((current) => current.map((issue) => issue.projectId === saved.id
          ? { ...issue, project: saved.name }
          : issue));
      }
      setNotice(creating ? "Project created." : "Project updated.");
    }
  }

  async function handleIssueAction(draft: IssueDraft) {
    if (!issueAction || issueAction.kind === "view") return;
    const action = issueAction;
    const creating = action.kind === "create";
    const deleting = action.kind === "delete";
    const path = creating ? "/issues" : `/issues/${encodeURIComponent(action.issue.recordId)}`;
    const fields = {
      title: draft.title, description: draft.description || null,
      status: draft.status, priority: draft.priority,
      ...(draft.assigneeId === "__legacy" ? {} : { assigneeId: draft.assigneeId || null }), dueDate: draft.dueDate || null,
    };
    const response = await fetch(`${API_URL}${path}`, {
      method: creating ? "POST" : deleting ? "DELETE" : "PATCH",
      credentials: "include",
      ...(deleting ? {} : {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(creating ? { ...fields, projectId: draft.projectId } : fields),
      }),
    });
    if (response.status === 401) {
      window.location.replace("/login");
      throw new Error("Your session has expired.");
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Unable to save issue");

    if (deleting) {
      setIssues((current) => current.filter((item) => item.recordId !== action.issue.recordId));
      setIssueNotice("Issue deleted.");
    } else {
      const saved: Issue = result.data;
      setIssues((current) => creating
        ? [...current, saved]
        : current.map((item) => item.recordId === saved.recordId ? saved : item));
      if (creating) {
        resetFilters();
        setProjectFilter(saved.projectId);
        setActive(issueView === "board" ? "Board" : "Issues");
      }
      setIssueNotice(creating ? `Issue ${saved.id} created.` : `Issue ${saved.id} updated.`);
    }
  }

  async function handleIssueMove(issue: Issue, nextStatus: IssueStatus) {
    if (!issue.canManage || issue.status === issueStatuses[nextStatus] ||
      moveLocks.current.has(issue.recordId)) return;

    moveLocks.current.add(issue.recordId);
    setMovingIssueIds(new Set(moveLocks.current));
    setIssueMoveError("");
    setIssueNotice("");
    try {
      const response = await fetch(`${API_URL}/issues/${encodeURIComponent(issue.recordId)}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to move issue");
      const saved: Issue = result.data;
      setIssues((current) => current.map((item) => item.recordId === saved.recordId ? saved : item));
      setIssueNotice(`${saved.id} moved to ${saved.status}.`);
    } catch (err) {
      setIssueMoveError(`Could not move ${issue.id}. ${err instanceof Error ? err.message : "Please try again."}`);
    } finally {
      moveLocks.current.delete(issue.recordId);
      setMovingIssueIds(new Set(moveLocks.current));
    }
  }

  const initials = user
    ? user.name
        .trim()
        .split(/\s+/)
        .map((word) => word[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "--";

  const completed = issues.filter((issue) => issue.status === "Done").length;

  const filteredIssues = filterIssues(issues, {
    search, status, priority, projectId: projectFilter, assignee, due, sort,
    userId: user?.id, board: issueView === "board", today: localDate(),
  });
  const hasFilters = Boolean(search || status !== "All" || priority !== "All" ||
    projectFilter || assignee !== "all" || due !== "all" || sort !== "default");

  const stats = [
    { label: "Total Projects", value: projects.length, icon: Layers3 },
    { label: "Open Issues", value: issues.length - completed, icon: Bug },
    {
      label: "In Progress",
      value: issues.filter((i) => i.status === "In Progress").length,
      icon: Clock3,
    },
    { label: "Completed", value: completed, icon: CircleCheck },
  ];
  if (loading) {
    return (
      <div className="min-h-screen bg-[#0d1014] text-emerald-300 grid place-items-center">
        Loading workspace...
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#0d1014] text-white flex flex-col items-center justify-center gap-4">
        <p className="text-red-400">{error}</p>

        <button
          onClick={() => window.location.reload()}
          className="bg-emerald-300 text-black px-5 py-2 rounded-lg"
        >
          Retry
        </button>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-[#0d1014] text-zinc-100 font-sans md:flex">
      {/* Sidebar */}
      <aside
        className={`border-b md:border-b-0 md:border-r border-white/8 bg-[#11161c] p-4 md:sticky md:top-0 md:h-screen ${collapsed ? "md:w-20" : "md:w-60"} shrink-0 transition-all`}
      >
        <div className="flex items-center gap-3 mb-7">
          <div className="bg-emerald-300 text-[#102219] rounded-xl p-2.5">
            <Layers3 size={22} />
          </div>

          <div className={collapsed ? "md:hidden" : ""}>
              <h1 className="font-bold text-xl tracking-tight">DevTrack</h1>
              <p className="text-xs text-zinc-500">Project workspace</p>
            </div>
        </div>

        <nav className="flex flex-wrap md:flex-col gap-2">
          {navigation.map(({ name, href, icon: Icon }) => (
            <a
              key={name}
              href={href}
              title={name}
              aria-current={active === name ? "location" : undefined}
              onClick={() => {
                if (name === "My Issues") {
                  resetFilters(); setAssignee("mine"); setIssueView("table"); setActive(name);
                } else if (name === "Issues") {
                  setAssignee("all"); setIssueView("table"); setActive(name);
                } else if (name === "Board") switchIssueView("board");
                else setActive(name);
              }}
              className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm transition-colors ${
                active === name
                  ? "bg-emerald-400/10 text-emerald-300"
                  : "text-zinc-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon size={19} />
              <span className={collapsed ? "md:hidden" : ""}>{name}</span>
            </a>
          ))}
        </nav>
      </aside>

      {/* Main workspace */}
      <main className="flex-1 min-w-0" id="overview">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-4 sm:px-6 py-4">
          <div className="flex items-center gap-4">
            <button
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setCollapsed(!collapsed)}
              className="hidden md:block text-zinc-400 hover:text-white"
            >
              {collapsed ? (
                <PanelLeftOpen size={21} />
              ) : (
                <PanelLeftClose size={21} />
              )}
            </button>
            <span className="text-sm text-zinc-400">Workspace / {active}</span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <span className="hidden lg:inline-flex text-xs text-emerald-300 bg-emerald-400/10 px-3 py-1.5 rounded-full">
              Project workspace
            </span>

            <div className="h-10 w-10 shrink-0 rounded-full bg-emerald-400/10 grid place-items-center text-sm font-semibold text-emerald-300">
              {initials}
            </div>

            <div className="hidden sm:block">
              <p className="text-sm font-medium">{user?.name}</p>

              <p className="text-xs text-zinc-400">{user?.role}</p>
            </div>

            <button
              onClick={handleLogout}
              disabled={loggingOut || !user}
              className="rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300 transition hover:border-red-400 hover:text-red-400 disabled:opacity-50"
            >
              {loggingOut ? "Signing out..." : "Sign out"}
            </button>

            {logoutError && (
              <p role="alert" className="text-xs text-red-400">
                {logoutError}
              </p>
            )}
          </div>
        </header>

        <div className="mx-auto max-w-[1500px] p-4 sm:p-5 md:p-8">
          <section className="mb-8">
            <h2 className="text-3xl font-semibold tracking-tight">
              Project overview
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              Track projects, manage issues and monitor team progress.
            </p>
          </section>

          {/* Statistics */}
          <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            {stats.map(({ label, value, icon: Icon }) => (
              <article
                key={label}
                className="min-w-0 rounded-2xl border border-white/8 bg-[#141a21] p-3 sm:p-5"
              >
                <div className="flex items-center justify-between mb-5">
                  <p className="text-sm text-zinc-400">{label}</p>
                  <Icon size={20} className="text-emerald-300" />
                </div>
                <p className="text-3xl font-semibold">{value}</p>
              </article>
            ))}
          </section>

          {/* Projects */}
          <section id="projects" className="mt-9 scroll-mt-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-semibold text-lg">Projects</h3>
              <button type="button" onClick={() => setProjectAction({ kind: "create" })}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-300 px-4 py-2.5 text-sm font-semibold text-[#102219] hover:bg-emerald-200">
                <Plus size={18} /> New project
              </button>
            </div>
            {notice && (
              <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-300">
                <span>{notice}</span>
                <button type="button" onClick={() => setNotice("")} aria-label="Dismiss message"><X size={16} /></button>
              </div>
            )}
            {projects.length === 0 && (
              <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-zinc-400">
                No projects yet. Create a project to get started.
              </div>
            )}

            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
              {projects.map((project) => {
                const tasks = issues.filter((i) => i.projectId === project.id);
                const done = tasks.filter((i) => i.status === "Done").length;
                const progress = tasks.length
                  ? Math.round((done / tasks.length) * 100)
                  : 0;

                return (
                  <article
                    key={project.id}
                    className="min-w-0 rounded-2xl border border-white/8 bg-[#141a21] p-3 sm:p-5"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="rounded-xl p-3 bg-white/5"
                        style={{ color: project.color }}
                      >
                        <FolderKanban size={22} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-medium break-words">{project.name}</h4>
                        <p className="text-xs text-zinc-500">{project.key} · {project.accessRole === "DEMO" ? "Demo" : project.accessRole.toLowerCase()}</p>
                      </div>
                      {project.canManage && (
                        <div className="flex shrink-0 gap-1">
                          <button type="button" title="Edit project" aria-label={`Edit ${project.name}`}
                            onClick={() => setProjectAction({ kind: "edit", project })}
                            className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-emerald-300"><Pencil size={16} /></button>
                          <button type="button" title="Delete project" aria-label={`Delete ${project.name}`}
                            onClick={() => setProjectAction({ kind: "delete", project })}
                            className="rounded-lg p-2 text-zinc-400 hover:bg-red-500/10 hover:text-red-300"><Trash2 size={16} /></button>
                        </div>
                      )}
                    </div>
                    {project.accessRole !== "DEMO" && <button type="button" onClick={() => setTeamProject(project)} className="mt-3 flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300 hover:border-emerald-400/40 hover:text-emerald-300"><UsersRound size={15} /> Team</button>}
                    {project.description && <p className="mt-4 break-words text-sm text-zinc-400">{project.description}</p>}

                    <div className="mt-6 flex justify-between text-xs text-zinc-400">
                      <span>
                        Progress · {done}/{tasks.length} issues
                      </span>
                      <span>{progress}%</span>
                    </div>
                    <div className="mt-3 h-1.5 bg-white/8 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${progress}%`,
                          background: project.color,
                        }}
                      />
                    </div>

                    <a
                      href="#issues"
                      onClick={() => {
                        resetFilters();
                        setProjectFilter(project.id);
                        setIssueView("table"); setActive("Issues");
                      }}
                      className="flex items-center gap-1 text-sm text-zinc-400 hover:text-white mt-5"
                    >
                      View issues <ArrowUpRight size={14} />
                    </a>
                  </article>
                );
              })}
            </div>
          </section>

          <Invitations onChanged={refreshWorkspace} />

          {/* Issue tracking */}
          <section
            id="issues"
            className="mt-9 scroll-mt-6 rounded-2xl border border-white/8 bg-[#141a21]"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-lg font-semibold">Issues</h3>
                <div role="group" aria-label="Issue view" className="inline-flex rounded-lg border border-white/10 bg-[#0d1014] p-1">
                  {([{ view: "table", label: "List", Icon: ListChecks }, { view: "board", label: "Board", Icon: Columns3 }] as const).map(({ view, label, Icon }) => (
                    <button key={view} type="button" aria-pressed={issueView === view}
                      onClick={() => switchIssueView(view)}
                      className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium ${issueView === view ? "bg-white/10 text-emerald-300" : "text-zinc-400 hover:text-white"}`}>
                      <Icon size={15} />{label}
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" disabled={!projects.some((project) => project.canManageIssues)}
                onClick={() => setIssueAction({ kind: "create", projectId: projectFilter })}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-300 px-4 py-2.5 text-sm font-semibold text-[#102219] hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-40">
                <Plus size={18} /> New issue
              </button>

              <div className="flex w-full flex-wrap gap-2">
                <div className="relative min-w-0 flex-[1_1_220px]">
                  <Search
                    size={16}
                    className="absolute left-3 top-3 text-zinc-500"
                  />
                  <input
                    aria-label="Search issues"
                    placeholder="Search issues, descriptions, people..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full bg-[#0d1014] rounded-lg border border-white/10 pl-9 pr-3 py-2.5 text-sm outline-none focus:border-emerald-400"
                  />
                </div>

                {issueView === "table" && <select
                  aria-label="Filter by status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="bg-[#0d1014] border border-white/10 rounded-lg px-3 py-2 text-sm"
                >
                  {statuses.map((item) => (
                    <option key={item} value={item}>{item === "All" ? "All statuses" : item}</option>
                  ))}
                </select>}
                <select aria-label="Filter by project" value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="max-w-full md:max-w-48 bg-[#0d1014] border border-white/10 rounded-lg px-3 py-2 text-sm">
                  <option value="">All projects</option>
                  {projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <select aria-label="Filter by priority" value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="bg-[#0d1014] border border-white/10 rounded-lg px-3 py-2 text-sm">
                  <option value="All">All priorities</option>
                  {Object.values(issuePriorities).map((item) => <option key={item}>{item}</option>)}
                </select>
                <select aria-label="Filter by assignee" value={assignee}
                  onChange={(e) => {
                    const value = e.target.value as AssigneeFilter;
                    setAssignee(value);
                    if (issueView === "table") setActive(value === "mine" ? "My Issues" : "Issues");
                  }}
                  className="max-w-full bg-[#0d1014] border border-white/10 rounded-lg px-3 py-2 text-sm">
                  <option value="all">All assignees</option>
                  <option value="mine">Assigned to me</option>
                  <option value="assigned">Assigned</option>
                  <option value="unassigned">Unassigned</option>
                </select>
                <select aria-label="Filter by due date" value={due} onChange={(e) => setDue(e.target.value as DueFilter)}
                  className="max-w-full bg-[#0d1014] border border-white/10 rounded-lg px-3 py-2 text-sm">
                  <option value="all">Any due date</option>
                  <option value="overdue">Overdue (open)</option>
                  <option value="today">Due today</option>
                  <option value="week">Due in next 7 days</option>
                  <option value="none">No due date</option>
                </select>
                <select aria-label="Sort issues" value={sort} onChange={(e) => setSort(e.target.value as IssueSort)}
                  className="max-w-full bg-[#0d1014] border border-white/10 rounded-lg px-3 py-2 text-sm">
                  <option value="default">Default order</option>
                  <option value="priority">Priority: highest first</option>
                  <option value="due">Due date: soonest first</option>
                  <option value="title">Title: A–Z</option>
                  <option value="key">Issue key</option>
                </select>
                {hasFilters && <button type="button" onClick={() => {
                  resetFilters(); setActive(issueView === "board" ? "Board" : "Issues");
                }} className="rounded-lg px-3 py-2 text-sm text-emerald-300 hover:bg-emerald-400/10">Clear filters</button>}
              </div>
            </div>

            {!projects.some((project) => project.canManageIssues) && (
              <p className="px-5 pb-4 text-sm text-zinc-400">Create a project or accept a contributor invitation to manage issues.</p>
            )}
            {issueNotice && (
              <div role="status" className="mx-5 mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-300">
                <span>{issueNotice}</span>
                <button type="button" onClick={() => setIssueNotice("")} aria-label="Dismiss issue message"><X size={16} /></button>
              </div>
            )}
            {issueMoveError && (
              <div role="alert" className="mx-5 mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-300">
                <span>{issueMoveError}</span>
                <button type="button" onClick={() => setIssueMoveError("")} aria-label="Dismiss move error"><X size={16} /></button>
              </div>
            )}
            {projectFilter && (
              <div className="flex flex-wrap items-center gap-2 px-5 pb-4 text-sm text-zinc-400">
                <span>Project:</span>
                <button type="button" onClick={() => setProjectFilter("")}
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-400/10 px-3 py-1 text-emerald-300">
                  {projects.find((project) => project.id === projectFilter)?.name ?? "Selected project"}
                  <X size={14} aria-label="Clear project filter" />
                </button>
              </div>
            )}
            {issueView === "table" ? <div className="overflow-x-auto">
              <table className="w-full min-w-[1020px] text-left text-sm">
                <thead className="bg-white/3 border-y border-white/8 text-zinc-500">
                  <tr>
                    {["ID", "Issue", "Status", "Priority", "Assignee", "Due date", "Actions"].map(
                      (label) => (
                        <th key={label} className="px-5 py-3 font-medium">
                          {label}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>

                <tbody>
                  {filteredIssues.map((issue) => (
                    <tr
                      key={issue.recordId}
                      className="border-b border-white/5 hover:bg-white/3"
                    >
                      <td className="px-5 py-4 font-mono text-xs text-zinc-400">
                        {issue.id}
                      </td>
                      <td className="px-5 py-4">
                        <button type="button" disabled={movingIssueIds.has(issue.recordId)} className="max-w-56 break-words text-left font-medium hover:text-emerald-300 hover:underline"
                          onClick={() => setIssueAction({ kind: "view", issue })}>{issue.title}</button>
                        <p className="mt-1 text-xs text-zinc-500">{issue.project}</p>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs whitespace-nowrap ${statusColors[issue.status]}`}
                        >
                          {issue.status}
                        </span>
                      </td>
                      <td
                        className={`px-5 py-4 ${["Critical", "High"].includes(issue.priority) ? "text-rose-300" : issue.priority === "Medium" ? "text-amber-300" : "text-zinc-400"}`}
                      >
                        {issue.priority}
                      </td>
                      <td className="px-5 py-4 text-zinc-400">
                        {issue.assignee || "Unassigned"}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-xs text-zinc-400">{issue.dueDate || "—"}</td>
                      <td className="px-5 py-4">
                        {issue.canManage ? (
                          <div className="flex gap-1">
                            <button type="button" disabled={movingIssueIds.has(issue.recordId)} aria-label={`Edit issue ${issue.id}`} title="Edit issue"
                              onClick={() => setIssueAction({ kind: "edit", issue })}
                              className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-emerald-300"><Pencil size={16} /></button>
                            <button type="button" disabled={movingIssueIds.has(issue.recordId)} aria-label={`Delete issue ${issue.id}`} title="Delete issue"
                              onClick={() => setIssueAction({ kind: "delete", issue })}
                              className="rounded-lg p-2 text-zinc-400 hover:bg-red-500/10 hover:text-red-300"><Trash2 size={16} /></button>
                          </div>
                        ) : <span className="text-xs text-zinc-500">Read only</span>}
                      </td>
                    </tr>
                  ))}
                  {filteredIssues.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-zinc-400">
                        No matching issues found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div> : <KanbanBoard issues={filteredIssues} pendingIds={movingIssueIds}
              onMove={handleIssueMove} onView={(issue) => setIssueAction({ kind: "view", issue })} />}

            <p aria-live="polite" className="p-5 text-xs text-zinc-400">
              Showing {filteredIssues.length} of {issues.length} issues
            </p>
          </section>
        </div>
      </main>
      {teamProject && <TeamDialog project={teamProject} onClose={() => setTeamProject(null)} onChanged={refreshWorkspace} />}
      {issueAction && (
        <IssueDialog action={issueAction} projects={projects} onDismiss={() => setIssueAction(null)} onSubmit={handleIssueAction} />
      )}
      {projectAction && (
        <ProjectDialog action={projectAction} onDismiss={() => setProjectAction(null)} onSubmit={handleProjectAction} />
      )}
    </div>
  );
}
