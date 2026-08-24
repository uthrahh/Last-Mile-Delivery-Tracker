/**
 * Seed script — populates enough demo data to exercise every flow in the
 * platform end to end: a handful of zones/areas (some sharing a zone, to
 * exercise intra-zone pricing; some in different zones for inter-zone),
 * one active rate card per (orderType x zoneRelation) combination, one
 * active COD rule, an admin, several delivery agents spread across zones,
 * and a couple of customers.
 *
 * Safe to re-run: it upserts by unique key (email / pincode / code) rather
 * than blindly inserting duplicates.
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { db, pool } from "./client";
import {
  zones,
  areas,
  rateCards,
  codRules,
  users,
  customerProfiles,
  agentProfiles,
} from "./schema";
import { hashPassword } from "../modules/auth/password";

async function upsertZone(name: string, code: string) {
  const existing = await db.query.zones.findFirst({ where: eq(zones.code, code) });
  if (existing) return existing;
  const [z] = await db.insert(zones).values({ name, code }).returning();
  return z;
}

async function upsertArea(
  name: string,
  pincode: string,
  zoneId: string,
  centroidLat: number,
  centroidLng: number
) {
  const existing = await db.query.areas.findFirst({ where: eq(areas.pincode, pincode) });
  if (existing) return existing;
  const [a] = await db
    .insert(areas)
    .values({ name, pincode, zoneId, centroidLat, centroidLng })
    .returning();
  return a;
}

async function upsertUser(input: {
  name: string;
  email: string;
  password: string;
  role: "CUSTOMER" | "AGENT" | "ADMIN";
  phone?: string;
}) {
  const existing = await db.query.users.findFirst({ where: eq(users.email, input.email) });
  if (existing) return existing;
  const passwordHash = await hashPassword(input.password);
  const [u] = await db
    .insert(users)
    .values({
      name: input.name,
      email: input.email,
      passwordHash,
      role: input.role,
      phone: input.phone,
    })
    .returning();
  return u;
}

async function main() {
  console.log("Seeding zones...");
  const north = await upsertZone("North Chennai", "CHN-N");
  const south = await upsertZone("South Chennai", "CHN-S");
  const central = await upsertZone("Central Chennai", "CHN-C");

  console.log("Seeding areas...");
  const anna = await upsertArea("Anna Nagar", "600040", north.id, 13.0850, 80.2101);
  const perambur = await upsertArea("Perambur", "600011", north.id, 13.1155, 80.2334);
  const adyar = await upsertArea("Adyar", "600020", south.id, 13.0012, 80.2565);
  const velachery = await upsertArea("Velachery", "600042", south.id, 12.9791, 80.2212);
  const tnagar = await upsertArea("T Nagar", "600017", central.id, 13.0418, 80.2341);
  const egmore = await upsertArea("Egmore", "600008", central.id, 13.0732, 80.2609);

  console.log("Seeding rate cards (B2C/B2B x intra/inter)...");
  const rateCardDefs = [
    { name: "B2C Intra-zone Standard", orderType: "B2C" as const, zoneRelation: "INTRA_ZONE" as const, baseWeightKg: 0.5, baseCharge: 40, additionalWeightStepKg: 0.5, additionalCharge: 15 },
    { name: "B2C Inter-zone Standard", orderType: "B2C" as const, zoneRelation: "INTER_ZONE" as const, baseWeightKg: 0.5, baseCharge: 60, additionalWeightStepKg: 0.5, additionalCharge: 20 },
    { name: "B2B Intra-zone Standard", orderType: "B2B" as const, zoneRelation: "INTRA_ZONE" as const, baseWeightKg: 5, baseCharge: 120, additionalWeightStepKg: 1, additionalCharge: 18 },
    { name: "B2B Inter-zone Standard", orderType: "B2B" as const, zoneRelation: "INTER_ZONE" as const, baseWeightKg: 5, baseCharge: 180, additionalWeightStepKg: 1, additionalCharge: 25 },
  ];
  for (const def of rateCardDefs) {
    const existing = await db.query.rateCards.findFirst({
      where: (rc, { and, eq: e }) =>
        and(e(rc.orderType, def.orderType), e(rc.zoneRelation, def.zoneRelation), e(rc.isActive, true)),
    });
    if (!existing) {
      await db.insert(rateCards).values(def);
    }
  }

  console.log("Seeding COD rule...");
  const existingCod = await db.query.codRules.findFirst({ where: eq(codRules.isActive, true) });
  if (!existingCod) {
    await db.insert(codRules).values({
      name: "Standard COD Surcharge",
      surchargeType: "PERCENTAGE",
      value: 2,
      minCharge: 10,
      maxCharge: 100,
    });
  }

  console.log("Seeding admin...");
  await upsertUser({
    name: "Platform Admin",
    email: "admin@delivery.local",
    password: "Admin@12345",
    role: "ADMIN",
    phone: "9800000000",
  });

  console.log("Seeding delivery agents...");
  const agentDefs = [
    { name: "Ravi Kumar", email: "ravi.agent@delivery.local", zone: north, lat: 13.09, lng: 80.21 },
    { name: "Priya Shankar", email: "priya.agent@delivery.local", zone: south, lat: 13.0, lng: 80.24 },
    { name: "Arjun Menon", email: "arjun.agent@delivery.local", zone: central, lat: 13.05, lng: 80.25 },
  ];
  for (const a of agentDefs) {
    const user = await upsertUser({
      name: a.name,
      email: a.email,
      password: "Agent@12345",
      role: "AGENT",
      phone: "9811111111",
    });
    const existingProfile = await db.query.agentProfiles.findFirst({
      where: eq(agentProfiles.userId, user.id),
    });
    if (!existingProfile) {
      await db.insert(agentProfiles).values({
        userId: user.id,
        homeZoneId: a.zone.id,
        currentLat: a.lat,
        currentLng: a.lng,
        isAvailable: true,
      });
    }
  }

  console.log("Seeding customers...");
  const customerDefs = [
    { name: "Meena Iyer", email: "meena.customer@delivery.local" },
    { name: "Karthik Rajan", email: "karthik.customer@delivery.local" },
  ];
  for (const c of customerDefs) {
    const user = await upsertUser({
      name: c.name,
      email: c.email,
      password: "Customer@12345",
      role: "CUSTOMER",
      phone: "9822222222",
    });
    const existingProfile = await db.query.customerProfiles.findFirst({
      where: eq(customerProfiles.userId, user.id),
    });
    if (!existingProfile) {
      await db.insert(customerProfiles).values({ userId: user.id });
    }
  }

  console.log("\nSeed complete. Demo accounts (password shown for local dev only):");
  console.log("  Admin:    admin@delivery.local / Admin@12345");
  console.log("  Agent:    ravi.agent@delivery.local / Agent@12345 (North zone)");
  console.log("  Agent:    priya.agent@delivery.local / Agent@12345 (South zone)");
  console.log("  Agent:    arjun.agent@delivery.local / Agent@12345 (Central zone)");
  console.log("  Customer: meena.customer@delivery.local / Customer@12345");
  console.log("  Customer: karthik.customer@delivery.local / Customer@12345");
  console.log("\nSample pincodes: 600040 (Anna Nagar/North), 600011 (Perambur/North),");
  console.log("  600020 (Adyar/South), 600042 (Velachery/South), 600017 (T Nagar/Central), 600008 (Egmore/Central)");

  await pool.end();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
