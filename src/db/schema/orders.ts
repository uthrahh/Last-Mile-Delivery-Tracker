import {
  pgTable,
  uuid,
  text,
  timestamp,
  real,
  jsonb,
  boolean,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import {
  orderTypeEnum,
  paymentTypeEnum,
  zoneRelationEnum,
  orderStatusEnum,
} from "./enums";
import { customerProfiles, users } from "./identity";
import { areas, zones } from "./geography";
import { rateCards, codRules } from "./pricing";

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderNumber: text("order_number").notNull(),

    customerId: uuid("customer_id")
      .notNull()
      .references(() => customerProfiles.id),
    createdByAdminId: uuid("created_by_admin_id").references(() => users.id),

    pickupAddress: text("pickup_address").notNull(),
    dropAddress: text("drop_address").notNull(),

    pickupAreaId: uuid("pickup_area_id")
      .notNull()
      .references(() => areas.id),
    dropAreaId: uuid("drop_area_id")
      .notNull()
      .references(() => areas.id),
    pickupZoneId: uuid("pickup_zone_id")
      .notNull()
      .references(() => zones.id),
    dropZoneId: uuid("drop_zone_id")
      .notNull()
      .references(() => zones.id),

    zoneRelation: zoneRelationEnum("zone_relation").notNull(),

    lengthCm: real("length_cm").notNull(),
    breadthCm: real("breadth_cm").notNull(),
    heightCm: real("height_cm").notNull(),

    actualWeightKg: real("actual_weight_kg").notNull(),
    volumetricWeightKg: real("volumetric_weight_kg").notNull(),
    chargeableWeightKg: real("chargeable_weight_kg").notNull(),

    orderType: orderTypeEnum("order_type").notNull(),
    paymentType: paymentTypeEnum("payment_type").notNull(),

    status: orderStatusEnum("status").notNull().default("CREATED"),

    currentAgentId: uuid("current_agent_id"),

    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    orderNumberIdx: uniqueIndex("orders_order_number_idx").on(
      table.orderNumber
    ),
    customerIdx: index("orders_customer_idx").on(table.customerId),
    statusIdx: index("orders_status_idx").on(table.status),
    agentIdx: index("orders_agent_idx").on(table.currentAgentId),
    pickupZoneIdx: index("orders_pickup_zone_idx").on(table.pickupZoneId),
    dropZoneIdx: index("orders_drop_zone_idx").on(table.dropZoneId),
  })
);

// Immutable snapshot of how a specific order's charge was computed. Written
// once at order-creation time and never mutated afterward (a correction is
// expressed as a *new* row with isCurrent=true, and the previous row is
// flipped to isCurrent=false — it is never deleted or edited in place).
export const orderPricings = pgTable(
  "order_pricings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),

    rateCardId: uuid("rate_card_id").references(() => rateCards.id),
    codRuleId: uuid("cod_rule_id").references(() => codRules.id),

    chargeableWeightKg: real("chargeable_weight_kg").notNull(),
    baseCharge: real("base_charge").notNull(),
    weightCharge: real("weight_charge").notNull(),
    codSurcharge: real("cod_surcharge").notNull(),
    totalCharge: real("total_charge").notNull(),

    rateCardSnapshot: jsonb("rate_card_snapshot").notNull(),
    codRuleSnapshot: jsonb("cod_rule_snapshot"),

    isCurrent: boolean("is_current").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    orderIdx: index("order_pricings_order_idx").on(table.orderId),
  })
);

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customerProfiles, {
    fields: [orders.customerId],
    references: [customerProfiles.id],
  }),
  pickupArea: one(areas, {
    fields: [orders.pickupAreaId],
    references: [areas.id],
  }),
  dropArea: one(areas, {
    fields: [orders.dropAreaId],
    references: [areas.id],
  }),
  pickupZone: one(zones, {
    fields: [orders.pickupZoneId],
    references: [zones.id],
  }),
  dropZone: one(zones, {
    fields: [orders.dropZoneId],
    references: [zones.id],
  }),
  pricings: many(orderPricings),
}));

export const orderPricingsRelations = relations(orderPricings, ({ one }) => ({
  order: one(orders, {
    fields: [orderPricings.orderId],
    references: [orders.id],
  }),
  rateCard: one(rateCards, {
    fields: [orderPricings.rateCardId],
    references: [rateCards.id],
  }),
  codRule: one(codRules, {
    fields: [orderPricings.codRuleId],
    references: [codRules.id],
  }),
}));
