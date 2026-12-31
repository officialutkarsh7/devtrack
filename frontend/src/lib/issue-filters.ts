import type { Issue } from "../types/issue";

export type AssigneeFilter = "all" | "mine" | "assigned" | "unassigned";
export type DueFilter = "all" | "overdue" | "today" | "week" | "none";
export type IssueSort = "default" | "priority" | "due" | "title" | "key";
export type IssueFilters = {
  search: string; status: string; priority: string; projectId: string;
  assignee: AssigneeFilter; due: DueFilter; sort: IssueSort;
  userId?: string; board: boolean; today: string;
};

export function localDate(date = new Date()): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")].join("-");
}

const priorityRank = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

export function filterIssues(issues: readonly Issue[], filters: IssueFilters): Issue[] {
  const terms = filters.search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const limit = new Date(filters.today + "T00:00:00Z");
  limit.setUTCDate(limit.getUTCDate() + 7);
  const weekEnd = limit.toISOString().slice(0, 10);
  const found = issues.filter(issue => {
    const assigned = Boolean(issue.assigneeId || issue.assignee?.trim());
    const haystack = [issue.id, issue.title, issue.project, assigned ? issue.assignee : "Unassigned",
      issue.description].join(" ").toLowerCase();
    if (!terms.every(term => haystack.includes(term))) return false;
    if (!filters.board && filters.status !== "All" && issue.status !== filters.status) return false;
    if (filters.priority !== "All" && issue.priority !== filters.priority) return false;
    if (filters.projectId && issue.projectId !== filters.projectId) return false;
    if (filters.assignee === "mine" && (!filters.userId || issue.assigneeId !== filters.userId)) return false;
    if (filters.assignee === "assigned" && !assigned) return false;
    if (filters.assignee === "unassigned" && assigned) return false;
    const due = issue.dueDate?.slice(0, 10);
    if (filters.due === "none" && due) return false;
    if (filters.due === "overdue" && (!due || due >= filters.today || issue.status === "Done")) return false;
    if (filters.due === "today" && due !== filters.today) return false;
    if (filters.due === "week" && (!due || due < filters.today || due > weekEnd)) return false;
    return true;
  });
  if (filters.sort === "priority") found.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);
  if (filters.sort === "due") found.sort((a, b) => (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31"));
  if (filters.sort === "title") found.sort((a, b) => collator.compare(a.title, b.title));
  if (filters.sort === "key") found.sort((a, b) => collator.compare(a.id, b.id));
  return found;
}
