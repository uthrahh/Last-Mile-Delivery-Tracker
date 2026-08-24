import { FormEvent, useEffect, useState } from "react";
import { Alert, Button, Input } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { ApiError, consumeSessionExpiredFlag } from "../lib/apiClient";
import { PublicLayout } from "../layout/PublicLayout";
import { Link, Navigate, useNavigate } from "../router/Router";
import { paths, roleHome } from "../router/routes";

export function LoginPage() {
  const { status, user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    if (consumeSessionExpiredFlag()) setSessionExpired(true);
  }, []);

  if (status === "authenticated" && user) {
    return <Navigate to={roleHome[user.role]} />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      // AuthContext state update triggers the redirect above on re-render,
      // but navigate proactively too in case that render is delayed.
      navigate(paths.login, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicLayout>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: "var(--text-lg)" }}>Sign in</h1>
          <p style={{ fontSize: "var(--text-sm)", color: "var(--color-ink-500)", marginTop: 4 }}>
            Customers, agents, and admins all sign in here.
          </p>
        </div>

        {sessionExpired && (
          <Alert tone="warning" title="You were signed out">
            Your session expired. Please sign in again to continue.
          </Alert>
        )}

        {error && <Alert tone="danger" title="Couldn't sign in">{error}</Alert>}

        <Input
          label="Email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <Button type="submit" loading={submitting} style={{ width: "100%" }}>
          Sign in
        </Button>

        <p style={{ fontSize: "var(--text-sm)", color: "var(--color-ink-500)", textAlign: "center" }}>
          New customer? <Link to={paths.register}>Create an account</Link>
        </p>
      </form>
    </PublicLayout>
  );
}
