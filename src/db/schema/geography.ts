import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  real,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const zones = pgTable(
  "zones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    code: text("code").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    nameIdx: uniqueIndex("zones_name_idx").on(table.name),
    codeIdx: uniqueIndex("zones_code_idx").on(table.code),
  })
);

export const areas = pgTable(
  "areas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    pincode: text("pincode").notNull(),
    zoneId: uuid("zone_id")
      .notNull()
      .references(() => zones.id),
    // Approximate centroid used as a proxy location for distance-based
    // agent assignment when neither party has a precise GPS fix. Optional:
    // zones can still operate on zone-compatibility alone without these.
    centroidLat: real("centroid_lat"),
    centroidLng: real("centroid_lng"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    pincodeIdx: uniqueIndex("areas_pincode_idx").on(table.pincode),
    zoneIdx: index("areas_zone_idx").on(table.zoneId),
  })
);

export const zonesRelations = relations(zones, ({ many }) => ({
  areas: many(areas),
}));

export const areasRelations = relations(areas, ({ one }) => ({
  zone: one(zones, {
    fields: [areas.zoneId],
    references: [zones.id],
  }),
}));
