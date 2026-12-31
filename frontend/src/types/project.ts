export type Project = {
  id: string;
  name: string;
  key: string;
  color: string;
  description: string | null;
  canManage: boolean;
  canManageIssues: boolean;
  accessRole: "ADMIN" | "OWNER" | "CONTRIBUTOR" | "VIEWER" | "DEMO";
};

export type ProjectDraft = {
  name: string;
  key: string;
  color: string;
  description: string;
};

export type ProjectAction =
  | { kind: "create" }
  | { kind: "edit" | "delete"; project: Project };
