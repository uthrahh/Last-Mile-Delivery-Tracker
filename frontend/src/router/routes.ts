import type { Role } from "../lib/apiClient";

export const paths = {
  login: "/login",
  register: "/register",
  forbidden: "/forbidden",

  customerHome: "/customer",
  customerOrders: "/customer/orders",
  customerOrderNew: "/customer/orders/new",
  customerTracking: "/customer/tracking",
  customerAccount: "/customer/account",

  agentHome: "/agent",
  agentDeliveries: "/agent/deliveries",
  agentAvailability: "/agent/availability",
  agentAccount: "/agent/account",

  adminHome: "/admin",
  adminOrders: "/admin/orders",
  adminAgents: "/admin/agents",
  adminZonesRates: "/admin/zones-rates",
  adminStaff: "/admin/staff",
  adminAccount: "/admin/account",
} as const;

/** Customer order sub-routes are dynamic (`:id`); this custom router has no
 * param matching, so callers build/parse these paths directly. */
export const customerOrderPaths = {
  detail: (id: string) => `/customer/orders/${id}`,
  confirmation: (id: string) => `/customer/orders/${id}/confirmation`,
  tracking: (id: string) => `/customer/tracking/${id}`,
};

/** Agent delivery detail is dynamic (`:id`) — same reasoning as customerOrderPaths. */
export const agentOrderPaths = {
  detail: (id: string) => `/agent/deliveries/${id}`,
};

/** Admin order detail is dynamic (`:id`) — same reasoning as customerOrderPaths. */
export const adminOrderPaths = {
  detail: (id: string) => `/admin/orders/${id}`,
};

/** Where an authenticated user of each role lands by default. */
export const roleHome: Record<Role, string> = {
  CUSTOMER: paths.customerHome,
  AGENT: paths.agentHome,
  ADMIN: paths.adminHome,
};

export interface NavEntry {
  label: string;
  path: string;
  icon: "home" | "package" | "map" | "user" | "truck" | "clock" | "users" | "layers" | "sliders";
}

/** Sidebar nav, and the source of truth breadcrumbs build their labels from. */
export const roleNav: Record<Role, NavEntry[]> = {
  CUSTOMER: [
    { label: "Overview", path: paths.customerHome, icon: "home" },
    { label: "Orders", path: paths.customerOrders, icon: "package" },
    { label: "Tracking", path: paths.customerTracking, icon: "map" },
    { label: "Account", path: paths.customerAccount, icon: "user" },
  ],
  AGENT: [
    { label: "Overview", path: paths.agentHome, icon: "home" },
    { label: "My deliveries", path: paths.agentDeliveries, icon: "truck" },
    { label: "Availability", path: paths.agentAvailability, icon: "clock" },
    { label: "Account", path: paths.agentAccount, icon: "user" },
  ],
  ADMIN: [
    { label: "Overview", path: paths.adminHome, icon: "home" },
    { label: "Orders", path: paths.adminOrders, icon: "package" },
    { label: "Agents", path: paths.adminAgents, icon: "users" },
    { label: "Zones & rate cards", path: paths.adminZonesRates, icon: "layers" },
    { label: "Staff", path: paths.adminStaff, icon: "sliders" },
    { label: "Account", path: paths.adminAccount, icon: "user" },
  ],
};

export const roleLabel: Record<Role, string> = {
  CUSTOMER: "Customer",
  AGENT: "Delivery agent",
  ADMIN: "Admin",
};

/** Label for a path segment's breadcrumb, keyed by full path. Falls back to a title-cased segment. */
export function labelForPath(path: string, role: Role): string {
  const entry = roleNav[role].find((n) => n.path === path);
  if (entry) return entry.label;
  if (path === roleHome[role]) return "Overview";
  const last = path.split("/").filter(Boolean).pop() ?? "";
  return last.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
