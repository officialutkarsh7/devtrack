-- Existing projects remain readable; unowned projects are managed by admins.
ALTER TABLE "Project" ADD COLUMN "description" TEXT,
ADD COLUMN "ownerId" TEXT;

CREATE INDEX "Project_ownerId_idx" ON "Project"("ownerId");

ALTER TABLE "Project" ADD CONSTRAINT "Project_ownerId_fkey"
FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
