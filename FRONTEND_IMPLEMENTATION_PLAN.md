# Frontend Implementation Plan

## 1. Current Frontend Architecture
**None exists yet.** This is a backend-only repo (Node.js 22 + Express 4 +
TypeScript + Drizzle ORM + PostgreSQL 16). No `frontend/`, `client/`, HTML,
or UI package.json found. `docs/architecture.md` already prescribes the
intended stack for the next phase: **React + TypeScript + Vite + TanStack
Query**, consuming the versioned REST API at `/api/v1/*`. Treat that as the
committed direction, not open for re-litigation.

No existing reusable components, routes, or styling system — greenfield.

## 2. Backend Facts Relevant to Frontend

- **Auth**: JWT access + refresh (bcrypt password hashing). `POST
  /api/v1/auth/register` (customer self-signup only), `/login`, `/refresh`,
  `GET /auth/me`. Agents/admins are provisioned by an admin
  (`POST /admin/users`) — no self-serve signup UI needed for those roles.
- **Roles**: `CUSTOMER`, `AGENT`, `ADMIN` (enum-gated via `requireRole`
  middleware). Three distinct shells, not one dashboard with hidden panels.
- **Core domain**: orders (with pickup/drop address+zone+area, dimensions,
  weight, order type B2B/B2C, payment type PREPAID/COD, status machine:
  CREATED → PICKED_UP → IN_TRANSIT → OUT_FOR_DELIVERY → DELIVERED/FAILED/
  CANCELLED), assignments (auto/manual, agent workload), reschedules,
  pricing quotes, zones/areas, rate cards, COD rules.

## 3. API Endpoints by Role

**Customer**
- `POST /auth/register`, `POST /auth/login`, `GET /auth/me`
- `POST /pricing/quote` — pre-order price preview
- `POST /orders`, `GET /orders`, `GET /orders/:id`
- `POST /orders/:id/cancel`, `POST /orders/:id/reschedule`,
  `GET /orders/:id/reschedules`

**Agent**
- `GET /agents/me`, `GET /agents/me/orders`
- `PATCH /agents/me/availability`, `PATCH /agents/me/location`
- `PATCH /orders/:id/status` — advance delivery status
- `GET /orders/:id`, `GET /orders/:id/reschedules`

**Admin**
- `GET/POST /admin/zones`, `/areas`, `/rate-cards`, `/cod-rules`
- `POST /admin/users` (create staff), `GET /admin/users`,
  `PATCH /admin/users/:id/active`
- `GET /admin/agents` (workload monitoring)
- `POST /admin/orders/:id/assign` (auto), `/assign-manual`
- `POST /orders/:id/override-status`
- Full visibility into `GET /orders` (all customers) and any order detail

## 4. Screens Required

**Customer**: Login/Register, Order creation (with live price quote),
Order list (filter/sort/paginate — already supported server-side), Order
detail/tracking timeline, Reschedule request, Cancel order.

**Agent**: Login, "My deliveries" list (assigned/active), Order detail
with status-advance action, Availability toggle, Location update
(background, minimal UI).

**Admin**: Login, Operations console: order list (all orders, override
status), Agent monitoring (workload table), Manual/auto assignment action,
Zones/Areas management, Rate cards & COD rules management, Staff user
management (create agent/admin, activate/deactivate).

## 5. Components Required (shared design system)
AppShell (role-specific nav), DataTable (sortable/paginated — reused
across orders/agents/users/rate cards), StatusBadge (order status →
color-restrained label), Form primitives (Input, Select, DatePicker),
OrderTimeline (status history), Toast/ErrorBanner, AuthGuard/RoleGuard
route wrapper, QuoteCalculator widget.

## 6. Implementation Order
1. Vite + React + TS scaffold; design tokens (typography, spacing, color —
   restrained/no gradients per `docs/architecture.md`); TanStack Query +
   axios/fetch client with JWT refresh interceptor.
2. Auth flow (login/register, token storage, `AuthGuard`/`RoleGuard`,
   route structure for 3 shells).
3. Customer shell: quote → create order → order list → order detail/track
   → cancel/reschedule.
4. Agent shell: assigned orders → status update → availability/location.
5. Admin shell: order oversight + override → assignment (auto/manual) →
   agent monitoring → zones/areas/rate cards/COD rules → staff management.
6. Polish: polling for tracking/agent lists (per architecture doc, no
   WebSockets yet), empty/error/loading states, responsiveness, a11y pass.

## 7. Integration Risks
- **No refresh-token rotation details confirmed in code inspected** — verify
  `auth.service.ts`/`jwt.ts` refresh behavior before building the axios
  interceptor (avoid infinite refresh loops).
- **Zone/Area selection UX**: orders require `pickupAreaId`/`dropAreaId`
  resolving to zones server-side — frontend needs an address/area picker
  fed by `GET /admin/areas` (currently admin-only endpoint; confirm if
  customers can read areas, or a public/customer-scoped list is needed).
- **Polling vs. real-time**: architecture doc commits to polling; confirm
  acceptable interval so agent/tracking views don't hit the 600/15min rate
  limit under multiple open tabs.
- **CORS_ORIGIN** is a single value in `.env.example` — confirm deployment
  target before hardcoding Vite dev server origin.
- **Status transition rules** live in `statusMachine.ts` — frontend must
  mirror allowed transitions per role to avoid dead-end UI actions (e.g.
  disable invalid status buttons rather than relying solely on server 400s).

## Design System — Build Note (this phase)
`frontend/` now contains the design system only (Vite + React + TS, zero
extra deps beyond react/react-dom): tokens.css (color/type/spacing/radius/
shadow/breakpoints), global.css, and `src/components/ui/` — Button, Badge/
StatusBadge, Input/Select, Card, Table, Alert, Dialog, Dropdown, Tabs,
Loading (Spinner/Skeleton), EmptyState/ErrorState, PageContainer, Sidebar/
NavItem, Header, AppShell. `App.tsx` is a style-guide showcase for
validation only, not an application screen. Sandbox had no registry
access, so full `vite build`/type-check wasn't possible; validated instead
via esbuild (bundled with the environment's global `tsx` package) —
every file transpiles cleanly and the full module graph bundles with no
resolution errors. Run `npm install && npm run dev` in a networked
environment to get full `tsc` type-checking before building app screens.

## Application Shell — Build Note (this phase)
Built the app shell only, per scope — no dashboards, order creation,
tracking, rate configuration, or agent assignment screens. Added:

- **Router** (`src/router/Router.tsx`, `routes.ts`): a small dependency-
  free router (History API, `Link`/`NavLink`/`Navigate`/`Routes`,
  `useLocation`/`useNavigate`). No new npm dependency was added because
  this sandbox has no registry access to install `react-router-dom` —
  swap it in later if the app outgrows this (hook shapes were kept
  close to react-router's so it's a low-effort swap). `routes.ts` is the
  single source of truth for paths, per-role sidebar nav, and breadcrumb
  labels — role route tables in `App.tsx` are generated from it, so nav
  and routes can't drift apart.
- **Auth** (`src/context/AuthContext.tsx`, `src/lib/apiClient.ts`): calls
  the real `/api/v1/auth/{login,register,me,refresh}` endpoints, stores
  tokens in `localStorage`, and retries a request once after a
  transparent refresh on 401. `vite.config.ts` proxies `/api` to
  `localhost:4000` in dev.
- **Guards** (`src/guards/`): `RequireAuth` (redirects to `/login`,
  shows a spinner while the session bootstraps) and `RequireRole`
  (redirects to `/forbidden` on a role mismatch).
- **Layout**: `AuthenticatedLayout` (header + role sidebar on desktop,
  a slide-in drawer under 768px, breadcrumbs) and `PublicLayout`
  (centered card for login/register). `Header.tsx` got one additive
  prop (`menuButton`) for the mobile nav toggle — no other design-system
  file was changed.
- **Pages**: `LoginPage`, `RegisterPage` (customer self-serve only, per
  the backend), `ForbiddenPage`, `NotFoundPage`, and a generic
  `PlaceholderPage` used for every nav destination ("Coming soon" —
  intentionally not the real dashboards). The original showcase `App.tsx`
  moved to `src/pages/dev/StyleGuidePage.tsx` (`/dev/styleguide`, not
  linked from nav) so it's still around for design QA.

**Validation performed**: no registry access here either, so the same
constraint applies — `vite build`/real `tsc` weren't runnable. Validated
by symlinking the sandbox's globally-installed React into a scratch
`node_modules` (removed before packaging) and bundling `src/main.tsx`
with esbuild: the full module graph resolves and transpiles with zero
errors. Router path-matching logic was also unit-checked directly, and
every role's nav paths were confirmed to be covered by the generated
route table. Run `npm install && npm run dev` in a networked environment
for real `tsc` type-checking and to click through the flows (login →
role-specific shell → sidebar/breadcrumb navigation → mobile drawer →
logout → login again; try a cross-role URL to confirm `/forbidden`
fires) before building the actual dashboard screens.

## Agent Shell — Build Note (this phase)
Implemented the full delivery-agent experience: real screens replacing
the AGENT placeholder routes from the app-shell phase, wired to the live
`/agents/*` and `/orders/*` endpoints — no simulated location,
assignment, or status data anywhere.

- **API bindings** (`lib/apiClient.ts`): added `AgentProfile`, the
  `agentsApi` group (`me`, `myOrders`, `updateAvailability`,
  `updateLocation`) and `ordersApi.updateStatus` (`PATCH
  /orders/:id/status`), matching `docs/api.md` and
  `tracking/statusMachine.ts` exactly (only `PICKED_UP → IN_TRANSIT →
  OUT_FOR_DELIVERY → DELIVERED`/`FAILED` are ever agent-settable).
- **Routing**: added `agentOrderPaths.detail(id)` to `routes.ts` and
  replaced `roleRoutes("AGENT")` in `App.tsx` with real routes:
  dashboard at `/agent`, a wildcard `/agent/deliveries/*` resolved by
  `AgentDeliveriesRoute` (list vs `:id`, same pattern as
  `CustomerOrdersRoute`), and `/agent/availability`. `/agent/account`
  stays a placeholder — out of scope.
- **Screens** (`pages/agent/`):
  - `AgentDashboardPage` — availability toggle, active/delivered/COD
    stat strip, and an "up next" preview (top 3 active deliveries,
    closest-to-completion first) with inline status-advance actions.
  - `AgentDeliveriesListPage` — every assigned delivery, tabbed
    Active/Delivered/All, polling every 20s.
  - `AgentDeliveryDetailPage` — route, package, and COD info; a
    newest-first tracking history; a sticky bottom action bar (mobile)
    with the single legal next-status action and a "Report failed
    delivery" action.
  - `AgentAvailabilityPage` — online/offline toggle plus a real
    `navigator.geolocation` fix pushed to `PATCH /agents/me/location`
    (never a fabricated coordinate — a denied/unsupported fix simply
    disables the button rather than faking a position).
  - `AgentDeliveryCard`, `FailureReportDialog`, `AvailabilityToggle`,
    `geolocation.ts`, `agent.utils.ts` (status-transition helpers
    mirroring the backend state machine, kept client-side only as a UX
    optimization — the server re-validates every transition) were
    already scaffolded from an earlier pass and are reused as-is, with
    two small type-safety fixes (`getNextStatus` now returns the exact
    agent-settable status union so it type-checks against
    `ordersApi.updateStatus` without a cast) and one UX fix (a failed
    status-advance in the list card now actually surfaces its error
    instead of failing silently).
  - Documented, load-bearing edge case: the backend clears
    `order.currentAgentId` the instant a delivery is marked `FAILED`
    (see `orders.service.ts`), so `GET /orders/:id` would 403 an agent
    who just failed that order. `AgentDeliveryDetailPage` navigates back
    to the list on a successful failure report instead of refetching a
    page it no longer has access to; the list simply stops showing the
    order on its next poll.
- **Not touched**: no customer or admin file was modified. The only
  shared files edited were `apiClient.ts` (additive exports only),
  `routes.ts` (additive `agentOrderPaths` export), and the AGENT branch
  of `App.tsx`'s route table.

**Validation performed**: same constraint as the app-shell phase — no
registry access, so `vite build`/`npm run dev` weren't runnable here.
Ran two independent checks instead: (1) esbuild bundled `src/main.tsx`
end-to-end (whole module graph, all roles) with zero resolution or
syntax errors; (2) real `tsc --noEmit` against the project's strict
`tsconfig.json`, using the sandbox's globally-installed `typescript`.
The only remaining `tsc` errors are `@types/react` not being installed
(no registry access) and a handful of pre-existing `key`-prop
false-positives already present in files from the earlier app-shell
phase (`SidebarNav.tsx`, `Loading.tsx`, `StyleGuidePage.tsx`) — both
categories predate this phase and disappear the moment `npm install`
can actually fetch `@types/react`. Two genuine type errors introduced
by this phase's new code were caught by this check and fixed (see
above). Run `npm install && npm run dev` in a networked environment for
full `tsc` type-checking and to click through the flows: log in as an
agent (see `docs/setup.md` for seeded credentials) → toggle availability
→ open an assigned delivery → advance it through
`PICKED_UP → IN_TRANSIT → OUT_FOR_DELIVERY → DELIVERED` → on a separate
order, report a failed delivery and confirm it drops off the list →
update location from `/agent/availability`.
