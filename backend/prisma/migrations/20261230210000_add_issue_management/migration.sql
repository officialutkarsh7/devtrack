-- Preserve all existing issue IDs and start each counter beyond its largest numeric suffix.
ALTER TABLE "Project" ADD COLUMN "nextIssueNumber" INTEGER NOT NULL DEFAULT 1;

UPDATE "Project" AS p
SET "nextIssueNumber" = COALESCE((
  SELECT MAX(substring(i."identifier" FROM '[0-9]+$')::integer)
  FROM "Issue" AS i
  WHERE i."projectId" = p."id"
    AND i."identifier" ~ '^[A-Z][A-Z0-9]*-[0-9]+$'
), 0) + 1;
