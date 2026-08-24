import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  PageContainer,
  PageHeader,
  Select,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { AdminUserRecord, Role, ZoneRecord, adminApi } from "../../lib/apiClient";
import { formatShortDate } from "./admin.utils";
import "./admin-shared.css";

const ROLE_TABS: { key: "ALL" | Role; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "CUSTOMER", label: "Customers" },
  { key: "AGENT", label: "Agents" },
  { key: "ADMIN", label: "Admins" },
];

export function AdminStaffPage() {
  const [users, setUsers] = useState<AdminUserRecord[] | null>(null);
  const [zones, setZones] = useState<ZoneRecord[]>([]);
  const [roleFilter, setRoleFilter] = useState<"ALL" | Role>("ALL");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      adminApi.listUsers(roleFilter === "ALL" ? undefined : roleFilter),
      adminApi.listZones(),
    ])
      .then(([usersRes, zonesRes]) => {
        if (!cancelled) {
          setUsers(usersRes.data);
          setZones(zonesRes.data);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load users.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [roleFilter, reloadToken]);

  const visible = useMemo(() => {
    if (!users) return [];
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }, [users, search]);

  async function handleToggleActive(user: AdminUserRecord) {
    if (!users) return;
    const nextActive = !user.isActive;
    try {
      await adminApi.setUserActive(user.id, nextActive);
      setUsers(users.map((u) => (u.id === user.id ? { ...u, isActive: nextActive } : u)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update account status.");
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Staff & accounts"
        description="Every account on the platform — customers, agents, and admins."
        action={
          <Button variant="primary" onClick={() => setAddOpen(true)}>
            Add staff account
          </Button>
        }
      />

      <div className="admin-filter-bar" role="tablist" aria-label="Filter by role">
        {ROLE_TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={roleFilter === t.key}
            className={`admin-filter-bar__chip${roleFilter === t.key ? " admin-filter-bar__chip--active" : ""}`}
            onClick={() => setRoleFilter(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="admin-toolbar">
        <Input
          className="admin-toolbar__search"
          placeholder="Search by name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search accounts"
        />
      </div>

      {error && (
        <ErrorState
          title="Couldn't load accounts"
          description={error}
          action={<Button onClick={() => setReloadToken((t) => t + 1)}>Retry</Button>}
        />
      )}

      {!error && loading && (
        <p className="admin-loading" role="status" aria-live="polite">
          Loading accounts…
        </p>
      )}

      {!error && !loading && visible.length === 0 && (
        <EmptyState title="No accounts match" description="Try a different search or role filter." />
      )}

      {!error && !loading && visible.length > 0 && (
        <Table>
          <THead>
            <TR>
              <TH>Name</TH>
              <TH>Email</TH>
              <TH>Role</TH>
              <TH>Phone</TH>
              <TH>Status</TH>
              <TH>Joined</TH>
              <TH align="right">Actions</TH>
            </TR>
          </THead>
          <TBody>
            {visible.map((u) => (
              <TR key={u.id}>
                <TD>{u.name}</TD>
                <TD className="mono">{u.email}</TD>
                <TD>
                  <Badge tone={u.role === "ADMIN" ? "primary" : u.role === "AGENT" ? "info" : "neutral"}>
                    {u.role}
                  </Badge>
                </TD>
                <TD>{u.phone ?? "—"}</TD>
                <TD>
                  <Badge tone={u.isActive ? "success" : "danger"}>{u.isActive ? "Active" : "Deactivated"}</Badge>
                </TD>
                <TD>{formatShortDate(u.createdAt)}</TD>
                <TD align="right">
                  <Button
                    variant={u.isActive ? "danger" : "secondary"}
                    size="sm"
                    onClick={() => handleToggleActive(u)}
                  >
                    {u.isActive ? "Deactivate" : "Reactivate"}
                  </Button>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}

      <AddStaffDialog
        open={addOpen}
        zones={zones}
        onClose={() => setAddOpen(false)}
        onCreated={() => {
          setAddOpen(false);
          setReloadToken((t) => t + 1);
        }}
      />
    </PageContainer>
  );
}

function AddStaffDialog({
  open,
  zones,
  onClose,
  onCreated,
}: {
  open: boolean;
  zones: ZoneRecord[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"AGENT" | "ADMIN">("AGENT");
  const [homeZoneId, setHomeZoneId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  function reset() {
    setName("");
    setEmail("");
    setPassword("");
    setPhone("");
    setRole("AGENT");
    setHomeZoneId("");
    setFormError(null);
  }

  function validate(): boolean {
    setFormError(null);
    if (name.trim().length < 2) {
      setFormError("Enter the account's full name.");
      return false;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setFormError("Enter a valid email address.");
      return false;
    }
    if (password.length < 8) {
      setFormError("Password must be at least 8 characters.");
      return false;
    }
    return true;
  }

  function handleSubmitClick() {
    if (!validate()) return;
    // Admin accounts carry full platform access — confirm before creating one.
    if (role === "ADMIN") {
      setConfirmOpen(true);
      return;
    }
    void create();
  }

  async function create() {
    setSubmitting(true);
    setFormError(null);
    try {
      await adminApi.createStaffUser({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
        phone: phone.trim() || undefined,
        homeZoneId: role === "AGENT" && homeZoneId ? homeZoneId : undefined,
      });
      reset();
      setConfirmOpen(false);
      onCreated();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not create account.");
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onClose={() => {
          if (!submitting) {
            reset();
            onClose();
          }
        }}
        title="Add staff account"
        footer={
          <>
            <Button variant="ghost" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSubmitClick} loading={submitting} disabled={submitting}>
              Create account
            </Button>
          </>
        }
      >
        {formError && (
          <Alert tone="danger" title="Couldn't create account">
            {formError}
          </Alert>
        )}
        <div className="admin-panel-list">
          <Input label="Full name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input
            label="Temporary password"
            type="password"
            hint="At least 8 characters. Share this with the account holder securely."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Input label="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Select label="Role" value={role} onChange={(e) => setRole(e.target.value as "AGENT" | "ADMIN")}>
            <option value="AGENT">Delivery agent</option>
            <option value="ADMIN">Admin</option>
          </Select>
          {role === "AGENT" && (
            <Select label="Home zone (optional)" value={homeZoneId} onChange={(e) => setHomeZoneId(e.target.value)}>
              <option value="">No home zone</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name} ({z.code})
                </option>
              ))}
            </Select>
          )}
        </div>
      </Dialog>

      <Dialog
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title="Confirm admin account"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={create} loading={submitting} disabled={submitting}>
              Yes, create admin account
            </Button>
          </>
        }
      >
        <p>
          You're creating an <strong>admin</strong> account for {name.trim() || "this person"} ({email.trim()}).
          Admins have full access to orders, agents, pricing, and other staff accounts. Continue?
        </p>
      </Dialog>
    </>
  );
}
