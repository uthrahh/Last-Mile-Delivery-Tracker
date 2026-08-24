import { ReactNode } from "react";
import { Spinner } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { Navigate } from "../router/Router";
import { paths } from "../router/routes";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  if (status === "loading") {
    return (
      <div style={{ display: "grid", placeItems: "center", height: "100vh" }}>
        <Spinner size={28} label="Checking your session" />
      </div>
    );
  }

  if (status === "unauthenticated") {
    return <Navigate to={paths.login} />;
  }

  return <>{children}</>;
}
