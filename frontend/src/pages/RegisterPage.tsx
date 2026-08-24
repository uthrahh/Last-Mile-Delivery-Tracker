import { FormEvent, useState } from "react";
import { Alert, Button, Input } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../lib/apiClient";
import { PublicLayout } from "../layout/PublicLayout";
import { Link, Navigate, useNavigate } from "../router/Router";
import { paths, roleHome } from "../router/routes";

export function RegisterPage() {
  const { status, user, register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === "authenticated" && user) {
    return <Navigate to={roleHome[user.role]} />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register({ name, email, password });
      navigate(paths.register, { replace: true });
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
          <h1 style={{ fontSize: "var(--text-lg)" }}>Create your account</h1>
          <p style={{ fontSize: "var(--text-sm)", color: "var(--color-ink-500)", marginTop: 4 }}>
            For customers booking deliveries. Agent and admin accounts are set up by an admin.
          </p>
        </div>

        {error && <Alert tone="danger" title="Couldn't create account">{error}</Alert>}

        <Input label="Full name" required value={name} onChange={(e) => setName(e.target.value)} />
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
          autoComplete="new-password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <Button type="submit" loading={submitting} style={{ width: "100%" }}>
          Create account
        </Button>

        <p style={{ fontSize: "var(--text-sm)", color: "var(--color-ink-500)", textAlign: "center" }}>
          Already have an account? <Link to={paths.login}>Sign in</Link>
        </p>
      </form>
    </PublicLayout>
  );
}
