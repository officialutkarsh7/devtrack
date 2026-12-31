import type { Prisma, ActivityKind } from "../generated/prisma/client.js";
import type { Actor } from "./access.service.js";

export type ActivityEvent = {
  issueId: string;
  kind: ActivityKind;
  fromValue?: string | null;
  toValue?: string | null;
};
export async function recordActivities(tx: Prisma.TransactionClient, actor: Actor, events: ActivityEvent[]) {
  if (!events.length) return;
  const user = await tx.user.findUniqueOrThrow({ where: { id: actor.id }, select: { name: true } });
  await tx.issueActivity.createMany({ data: events.map(event => ({
    ...event, actorId: actor.id, actorName: user.name,
  })) });
}
