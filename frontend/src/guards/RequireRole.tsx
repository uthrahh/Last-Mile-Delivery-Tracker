import { ReactNode } from "react";
import { Role } from "../lib/apiClient";
import { useAuth } from "../context/AuthContext";
import { Navigate } from "../router/Router";
import { paths } from "../router/routes";

export function RequireRole({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const { user } = useAuth();

  // RequireAuth should already guarantee `user`, but stay defensive —
  // an unauthenticated render here just bounces to login rather than crash.
  if (!user) return <Navigate to={paths.login} />;

  if (!allow.includes(user.role)) {
    return <Navigate to={paths.forbidden} />;
  }

  return <>{children}</>;
}
