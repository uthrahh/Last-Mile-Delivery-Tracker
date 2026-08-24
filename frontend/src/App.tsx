import { ReactNode } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { RequireAuth } from "./guards/RequireAuth";
import { RequireRole } from "./guards/RequireRole";
import { AuthenticatedLayout } from "./layout/AuthenticatedLayout";
import { ForbiddenPage } from "./pages/ForbiddenPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { RegisterPage } from "./pages/RegisterPage";
import { StyleGuidePage } from "./pages/dev/StyleGuidePage";
import { CustomerDashboardPage } from "./pages/customer/CustomerDashboardPage";
import { CustomerOrdersRoute } from "./pages/customer/CustomerOrdersRoute";
import { CustomerTrackingRoute } from "./pages/customer/CustomerTrackingRoute";
import { AgentDashboardPage } from "./pages/agent/AgentDashboardPage";
import { AgentDeliveriesRoute } from "./pages/agent/AgentDeliveriesRoute";
import { AgentAvailabilityPage } from "./pages/agent/AgentAvailabilityPage";
import { Navigate, RouteDef, RouterProvider, Routes, useLocation } from "./router/Router";
import { paths, roleHome } from "./router/routes";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AdminOrdersRoute } from "./pages/admin/AdminOrdersRoute";
import { AdminAgentsPage } from "./pages/admin/AdminAgentsPage";
import { AdminZonesRatesPage } from "./pages/admin/AdminZonesRatesPage";
import { AdminStaffPage } from "./pages/admin/AdminStaffPage";

function AuthenticatedRoute({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <AuthenticatedLayout>{children}</AuthenticatedLayout>
    </RequireAuth>
  );
}

function guardedCustomer(element: JSX.Element): JSX.Element {
  return (
    <AuthenticatedRoute>
      <RequireRole allow={["CUSTOMER"]}>{element}</RequireRole>
    </AuthenticatedRoute>
  );
}

/**
 * Real customer screens. Orders and tracking are each a single wildcard
 * route because the app's minimal router has no `:id` param matching —
 * the resolver components below parse the trailing path segment(s)
 * themselves (list vs new vs :id vs :id/confirmation).
 */
function customerRoutes(): RouteDef[] {
  return [
    { path: paths.customerHome, element: guardedCustomer(<CustomerDashboardPage />) },
    { path: `${paths.customerOrders}/*`, element: guardedCustomer(<CustomerOrdersRoute />) },
    { path: `${paths.customerTracking}/*`, element: guardedCustomer(<CustomerTrackingRoute />) },
    { path: paths.customerAccount, element: guardedCustomer(<PlaceholderPage title="Account" />) },
  ];
}

function guardedAgent(element: JSX.Element): JSX.Element {
  return (
    <AuthenticatedRoute>
      <RequireRole allow={["AGENT"]}>{element}</RequireRole>
    </AuthenticatedRoute>
  );
}

/**
 * Real agent screens. Deliveries is a single wildcard route for the same
 * reason as customer orders — the resolver parses list vs `:id` itself.
 */
function agentRoutes(): RouteDef[] {
  return [
    { path: paths.agentHome, element: guardedAgent(<AgentDashboardPage />) },
    { path: `${paths.agentDeliveries}/*`, element: guardedAgent(<AgentDeliveriesRoute />) },
    { path: paths.agentAvailability, element: guardedAgent(<AgentAvailabilityPage />) },
    { path: paths.agentAccount, element: guardedAgent(<PlaceholderPage title="Account" />) },
  ];
}

function guardedAdmin(element: JSX.Element): JSX.Element {
  return (
    <AuthenticatedRoute>
      <RequireRole allow={["ADMIN"]}>{element}</RequireRole>
    </AuthenticatedRoute>
  );
}

/**
 * Real admin screens. Orders is a wildcard route for the same reason as
 * customer orders / agent deliveries — the resolver parses list vs `:id`.
 */
function adminRoutes(): RouteDef[] {
  return [
    { path: paths.adminHome, element: guardedAdmin(<AdminDashboardPage />) },
    { path: `${paths.adminOrders}/*`, element: guardedAdmin(<AdminOrdersRoute />) },
    { path: paths.adminAgents, element: guardedAdmin(<AdminAgentsPage />) },
    { path: paths.adminZonesRates, element: guardedAdmin(<AdminZonesRatesPage />) },
    { path: paths.adminStaff, element: guardedAdmin(<AdminStaffPage />) },
    { path: paths.adminAccount, element: guardedAdmin(<PlaceholderPage title="Account" />) },
  ];
}

function RootRedirect() {
  const { status, user } = useAuth();
  if (status === "loading") return null;
  if (status === "authenticated" && user) return <Navigate to={roleHome[user.role]} />;
  return <Navigate to={paths.login} />;
}

function AppRoutes() {
  // Subscribing here ensures this component (and the route table below)
  // re-renders on every navigation, not just RouterProvider's own state.
  useLocation();

  const routes: RouteDef[] = [
    { path: "/", element: <RootRedirect /> },
    { path: paths.login, element: <LoginPage /> },
    { path: paths.register, element: <RegisterPage /> },
    {
      path: paths.forbidden,
      element: (
        <AuthenticatedRoute>
          <ForbiddenPage />
        </AuthenticatedRoute>
      ),
    },
    // Dev-only reference for the design system; not linked from any nav.
    { path: "/dev/styleguide", element: <StyleGuidePage /> },
    ...customerRoutes(),
    ...agentRoutes(),
    ...adminRoutes(),
  ];

  return <Routes routes={routes} notFound={<NotFoundPage />} />;
}

export default function App() {
  return (
    <RouterProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </RouterProvider>
  );
}
