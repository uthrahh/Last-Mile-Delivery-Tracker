import { and, eq } from "drizzle-orm";
import { db } from "../../db/client";
import {
  zones,
  areas,
  rateCards,
  codRules,
  users,
  agentProfiles,
} from "../../db/schema";
import { ConflictError, NotFoundError } from "../../common/errors/AppError";
import { createStaffUser as authCreateStaffUser } from "../auth/auth.service";

// --- Zones -----------------------------------------------------------------

export async function createZone(input: { name: string; code: string }) {
  return (
    await db
      .insert(zones)
      .values({ name: input.name, code: input.code.toUpperCase() })
      .returning()
  )[0];
}

export async function listZones() {
  return db.query.zones.findMany({ with: { areas: true } });
}

// --- Areas -------------------------------------------------------------------

export async function createArea(input: {
  name: string;
  pincode: string;
  zoneId: string;
  centroidLat?: number;
  centroidLng?: number;
}) {
  const zone = await db.query.zones.findFirst({ where: eq(zones.id, input.zoneId) });
  if (!zone) throw new NotFoundError("Zone");

  const existing = await db.query.areas.findFirst({
    where: eq(areas.pincode, input.pincode),
  });
  if (existing) {
    throw new ConflictError(`Pincode ${input.pincode} is already mapped to an area`);
  }

  return (
    await db
      .insert(areas)
      .values({
        name: input.name,
        pincode: input.pincode,
        zoneId: input.zoneId,
        centroidLat: input.centroidLat,
        centroidLng: input.centroidLng,
      })
      .returning()
  )[0];
}

export async function listAreas() {
  return db.query.areas.findMany({ with: { zone: true } });
}

// --- Rate cards --------------------------------------------------------------

/**
 * Creating a new active rate card for a given (orderType, zoneRelation)
 * automatically deactivates the previous one instead of leaving two
 * simultaneously "active" cards competing for the same lookup — the
 * pricing engine always expects at most one. The old row is never deleted,
 * only flipped to isActive=false, preserving it for OrderPricing audit
 * trails that reference it directly.
 */
export async function createRateCard(input: {
  name: string;
  orderType: "B2B" | "B2C";
  zoneRelation: "INTRA_ZONE" | "INTER_ZONE";
  baseWeightKg: number;
  baseCharge: number;
  additionalWeightStepKg: number;
  additionalCharge: number;
  effectiveFrom?: Date;
  effectiveTo?: Date;
}) {
  return db.transaction(async (tx) => {
    await tx
      .update(rateCards)
      .set({ isActive: false, effectiveTo: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(rateCards.orderType, input.orderType),
          eq(rateCards.zoneRelation, input.zoneRelation),
          eq(rateCards.isActive, true)
        )
      );

    const [created] = await tx
      .insert(rateCards)
      .values({
        name: input.name,
        orderType: input.orderType,
        zoneRelation: input.zoneRelation,
        baseWeightKg: input.baseWeightKg,
        baseCharge: input.baseCharge,
        additionalWeightStepKg: input.additionalWeightStepKg,
        additionalCharge: input.additionalCharge,
        effectiveFrom: input.effectiveFrom ?? new Date(),
        effectiveTo: input.effectiveTo,
      })
      .returning();

    return created;
  });
}

export async function listRateCards() {
  return db.query.rateCards.findMany({
    orderBy: (rc, { desc }) => [desc(rc.createdAt)],
  });
}

// --- COD rules -----------------------------------------------------------------

export async function createCodRule(input: {
  name: string;
  surchargeType: "FLAT" | "PERCENTAGE";
  value: number;
  minCharge: number;
  maxCharge?: number;
}) {
  return db.transaction(async (tx) => {
    await tx
      .update(codRules)
      .set({ isActive: false, effectiveTo: new Date(), updatedAt: new Date() })
      .where(eq(codRules.isActive, true));

    const [created] = await tx.insert(codRules).values(input).returning();
    return created;
  });
}

export async function listCodRules() {
  return db.query.codRules.findMany({ orderBy: (cr, { desc }) => [desc(cr.createdAt)] });
}

// --- Users ---------------------------------------------------------------------

export async function createStaffUser(input: {
  name: string;
  email: string;
  password: string;
  role: "AGENT" | "ADMIN";
  phone?: string;
  homeZoneId?: string;
}) {
  return authCreateStaffUser(input);
}

export async function listUsers(role?: "CUSTOMER" | "AGENT" | "ADMIN") {
  return db.query.users.findMany({
    where: role ? eq(users.role, role) : undefined,
    orderBy: (u, { desc }) => [desc(u.createdAt)],
  });
}

export async function setUserActive(userId: string, isActive: boolean) {
  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user) throw new NotFoundError("User");
  return (
    await db
      .update(users)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning()
  )[0];
}

// --- Agent monitoring ------------------------------------------------------------

export async function listAgentsWithWorkload() {
  const rows = await db.query.agentProfiles.findMany({
    with: { user: true, homeZone: true },
  });
  return rows;
}
