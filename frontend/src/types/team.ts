export type TeamRole = "CONTRIBUTOR" | "VIEWER";
export type TeamMember = {
  userId: string;
  name: string;
  email: string | null;
  role: TeamRole | "OWNER";
  status: "INVITED" | "ACTIVE";
};
export type Team = { canManage: boolean; members: TeamMember[] };
export type Invitation = {
  projectId: string;
  role: TeamRole;
  project: { name: string; key: string; owner: { name: string } | null };
};
