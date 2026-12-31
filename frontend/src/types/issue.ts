export const issueStatuses = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  IN_REVIEW: "In Review",
  DONE: "Done",
} as const;
export const issuePriorities = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  CRITICAL: "Critical",
} as const;

export type IssueStatus = keyof typeof issueStatuses;
export type IssuePriority = keyof typeof issuePriorities;

export type Issue = {
  id: string; // Human-readable key, e.g. WEB-107
  recordId: string; // Stable database ID for API requests
  title: string;
  description: string | null;
  project: string;
  projectId: string;
  status: (typeof issueStatuses)[IssueStatus];
  priority: (typeof issuePriorities)[IssuePriority];
  assignee: string | null;
  assigneeId: string | null;
  dueDate: string | null;
  canManage: boolean;
};

export type IssueDraft = {
  projectId: string;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  assigneeId: string;
  dueDate: string;
};

export type IssueAction =
  | { kind: "create"; projectId?: string }
  | { kind: "view" | "edit" | "delete"; issue: Issue };
