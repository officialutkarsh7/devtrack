export type IssueComment = {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  canDelete: boolean;
};
export type Activity = {
  id: string;
  actorName: string;
  kind: "ISSUE_CREATED" | "STATUS_CHANGED" | "ASSIGNEE_CHANGED" | "PRIORITY_CHANGED" | "COMMENT_ADDED" | "COMMENT_EDITED" | "COMMENT_DELETED";
  fromValue: string | null;
  toValue: string | null;
  createdAt: string;
};
export type Page<T> = { items: T[]; nextCursor: string | null };
export type CommentPage = Page<IssueComment> & { canComment: boolean };
