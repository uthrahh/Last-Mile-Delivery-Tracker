import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  real,
  index,
} from "drizzle-orm/pg-core";
import { orderTypeEnum, zoneRelationEnum, codSurchargeTypeEnum } from "./enums";
import { zones } from "./geography";

// A rate card defines the charge curve for one (orderType, zoneRelation)
// combination. Multiple historical rows may exist for the same combination;
// only the row with isActive=true (and within its effective window) should
// be used by the pricing engine when quoting NEW orders. Old rows remain in
// the table forever for audit purposes — see OrderPricing.rateCardSnapshot.
export const rateCards = pgTable(
  "rate_cards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    orderType: orderTypeEnum("order_type").notNull(),
    zoneRelation: zoneRelationEnum("zone_relation").notNull(),

    baseWeightKg: real("base_weight_kg").notNull(),
    baseCharge: real("base_charge").notNull(),
    additionalWeightStepKg: real("additional_weight_step_kg").notNull(),
    additionalCharge: real("additional_charge").notNull(),

    isActive: boolean("is_active").notNull().default(true),
    effectiveFrom: timestamp("effective_from", { withTimezone: true })
      .notNull()
      .defaultNow(),
    effectiveTo: timestamp("effective_to", { withTimezone: true }),

    zoneId: uuid("zone_id").references(() => zones.id),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    lookupIdx: index("rate_cards_lookup_idx").on(
      table.orderType,
      table.zoneRelation,
      table.isActive
    ),
  })
);

export const codRules = pgTable(
  "cod_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    surchargeType: codSurchargeTypeEnum("surcharge_type").notNull(),
    value: real("value").notNull(),
    minCharge: real("min_charge").notNull().default(0),
    maxCharge: real("max_charge"),
    isActive: boolean("is_active").notNull().default(true),
    effectiveFrom: timestamp("effective_from", { withTimezone: true })
      .notNull()
      .defaultNow(),
    effectiveTo: timestamp("effective_to", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    activeIdx: index("cod_rules_active_idx").on(table.isActive),
  })
);
