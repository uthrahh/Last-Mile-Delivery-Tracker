import { eq } from "drizzle-orm";
import { db } from "../../db/client";
import { agentProfiles, orders } from "../../db/schema";
import { NotFoundError } from "../../common/errors/AppError";

export async function getAgentProfileByUserId(userId: string) {
  const profile = await db.query.agentProfiles.findFirst({
    where: eq(agentProfiles.userId, userId),
    with: { homeZone: true },
  });
  if (!profile) throw new NotFoundError("Agent profile");
  return profile;
}

export async function updateAvailability(userId: string, isAvailable: boolean) {
  const profile = await getAgentProfileByUserId(userId);
  const [updated] = await db
    .update(agentProfiles)
    .set({ isAvailable, updatedAt: new Date() })
    .where(eq(agentProfiles.id, profile.id))
    .returning();
  return updated;
}

export async function updateLocation(userId: string, lat: number, lng: number) {
  const profile = await getAgentProfileByUserId(userId);
  const [updated] = await db
    .update(agentProfiles)
    .set({ currentLat: lat, currentLng: lng, lastLocationAt: new Date(), updatedAt: new Date() })
    .where(eq(agentProfiles.id, profile.id))
    .returning();
  return updated;
}

export async function getAssignedOrders(userId: string) {
  const profile = await getAgentProfileByUserId(userId);
  return db.query.orders.findMany({
    where: eq(orders.currentAgentId, profile.id),
    orderBy: (o, { desc }) => [desc(o.updatedAt)],
    with: { pickupArea: { with: { zone: true } }, dropArea: { with: { zone: true } } },
  });
}
