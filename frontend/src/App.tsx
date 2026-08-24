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
import { Navigate, RouteDef, RouterProvider, Routes, useLocation } from "./router/Router";
import { Role } from "./lib/apiClient";
import { paths, roleHome, roleNav } from "./router/routes";

function AuthenticatedRoute({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <AuthenticatedLayout>{children}</AuthenticatedLayout>
    </RequireAuth>
  );
}

/** Builds one PlaceholderPage route per nav entry for a role, guarded to that role. */
function roleRoutes(role: Role): RouteDef[] {
  return roleNav[role].map((entry) => ({
    path: entry.path,
    element: (
      <AuthenticatedRoute>
        <RequireRole allow={[role]}>
          <PlaceholderPage title={entry.label} />
        </RequireRole>
      </AuthenticatedRoute>
    ),
  }));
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
    ...roleRoutes("AGENT"),
    ...roleRoutes("ADMIN"),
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
