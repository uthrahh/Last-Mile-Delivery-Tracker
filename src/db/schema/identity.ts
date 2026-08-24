import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  real,
  integer,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { roleEnum } from "./enums";
import { zones } from "./geography";

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: roleEnum("role").notNull(),
    name: text("name").notNull(),
    phone: text("phone"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    emailIdx: uniqueIndex("users_email_idx").on(table.email),
    roleIdx: index("users_role_idx").on(table.role),
  })
);

export const customerProfiles = pgTable(
  "customer_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    defaultAddress: text("default_address"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    userIdx: uniqueIndex("customer_profiles_user_idx").on(table.userId),
  })
);

export const agentProfiles = pgTable(
  "agent_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    isAvailable: boolean("is_available").notNull().default(true),
    currentLat: real("current_lat"),
    currentLng: real("current_lng"),
    lastLocationAt: timestamp("last_location_at", { withTimezone: true }),
    homeZoneId: uuid("home_zone_id").references(() => zones.id),
    maxActiveOrders: integer("max_active_orders").notNull().default(15),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    userIdx: uniqueIndex("agent_profiles_user_idx").on(table.userId),
    availableIdx: index("agent_profiles_available_idx").on(
      table.isAvailable
    ),
    homeZoneIdx: index("agent_profiles_home_zone_idx").on(table.homeZoneId),
  })
);

export const usersRelations = relations(users, ({ one }) => ({
  customerProfile: one(customerProfiles, {
    fields: [users.id],
    references: [customerProfiles.userId],
  }),
  agentProfile: one(agentProfiles, {
    fields: [users.id],
    references: [agentProfiles.userId],
  }),
}));

export const customerProfilesRelations = relations(
  customerProfiles,
  ({ one }) => ({
    user: one(users, {
      fields: [customerProfiles.userId],
      references: [users.id],
    }),
  })
);

export const agentProfilesRelations = relations(
  agentProfiles,
  ({ one }) => ({
    user: one(users, {
      fields: [agentProfiles.userId],
      references: [users.id],
    }),
    homeZone: one(zones, {
      fields: [agentProfiles.homeZoneId],
      references: [zones.id],
    }),
  })
);
