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
import { AgentWithWorkload, ZoneRecord, adminApi } from "../../lib/apiClient";
import "./admin-shared.css";

export function AdminAgentsPage() {
  const [agents, setAgents] = useState<AgentWithWorkload[] | null>(null);
  const [zones, setZones] = useState<ZoneRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [search, setSearch] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState<"ALL" | "AVAILABLE" | "UNAVAILABLE">("ALL");

  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([adminApi.listAgents(), adminApi.listZones()])
      .then(([agentsRes, zonesRes]) => {
        if (!cancelled) {
          setAgents(agentsRes.data);
          setZones(zonesRes.data);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load agents.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const visible = useMemo(() => {
    if (!agents) return [];
    const q = search.trim().toLowerCase();
    return agents.filter((a) => {
      if (availabilityFilter === "AVAILABLE" && !a.isAvailable) return false;
      if (availabilityFilter === "UNAVAILABLE" && a.isAvailable) return false;
      if (!q) return true;
      return a.user.name.toLowerCase().includes(q) || a.user.email.toLowerCase().includes(q);
    });
  }, [agents, search, availabilityFilter]);

  async function handleToggleActive(agent: AgentWithWorkload) {
    if (!agents) return;
    const nextActive = !agent.user.isActive;
    try {
      await adminApi.setUserActive(agent.userId, nextActive);
      setAgents(
        agents.map((a) => (a.id === agent.id ? { ...a, user: { ...a.user, isActive: nextActive } } : a))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update agent status.");
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Agents"
        description="Delivery agent roster, availability, and account status."
        action={
          <Button variant="primary" onClick={() => setAddOpen(true)}>
            Add agent
          </Button>
        }
      />

      <div className="admin-toolbar">
        <Input
          className="admin-toolbar__search"
          placeholder="Search by name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search agents"
        />
        <div className="admin-toolbar__filters">
          <Select
            aria-label="Filter by availability"
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value as typeof availabilityFilter)}
          >
            <option value="ALL">All agents</option>
            <option value="AVAILABLE">Available</option>
            <option value="UNAVAILABLE">Unavailable</option>
          </Select>
        </div>
      </div>

      {error && (
        <ErrorState
          title="Couldn't load agents"
          description={error}
          action={<Button onClick={() => setReloadToken((t) => t + 1)}>Retry</Button>}
        />
      )}

      {!error && loading && (
        <p className="admin-loading" role="status" aria-live="polite">
          Loading agents…
        </p>
      )}

      {!error && !loading && visible.length === 0 && (
        <EmptyState title="No agents match" description="Try a different search or filter." />
      )}

      {!error && !loading && visible.length > 0 && (
        <Table>
          <THead>
            <TR>
              <TH>Agent</TH>
              <TH>Email</TH>
              <TH>Home zone</TH>
              <TH>Capacity</TH>
              <TH>Availability</TH>
              <TH>Account</TH>
              <TH align="right">Actions</TH>
            </TR>
          </THead>
          <TBody>
            {visible.map((a) => (
              <TR key={a.id}>
                <TD>{a.user.name}</TD>
                <TD className="mono">{a.user.email}</TD>
                <TD>{a.homeZone?.name ?? "—"}</TD>
                <TD numeric>{a.maxActiveOrders} max</TD>
                <TD>
                  <Badge tone={a.isAvailable ? "success" : "neutral"}>
                    {a.isAvailable ? "Available" : "Unavailable"}
                  </Badge>
                </TD>
                <TD>
                  <Badge tone={a.user.isActive ? "success" : "danger"}>
                    {a.user.isActive ? "Active" : "Deactivated"}
                  </Badge>
                </TD>
                <TD align="right">
                  <Button
                    variant={a.user.isActive ? "danger" : "secondary"}
                    size="sm"
                    onClick={() => handleToggleActive(a)}
                  >
                    {a.user.isActive ? "Deactivate" : "Reactivate"}
                  </Button>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}

      <AddAgentDialog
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

function AddAgentDialog({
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
  const [homeZoneId, setHomeZoneId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function reset() {
    setName("");
    setEmail("");
    setPassword("");
    setPhone("");
    setHomeZoneId("");
    setFormError(null);
  }

  async function handleSubmit() {
    setFormError(null);
    if (name.trim().length < 2) return setFormError("Enter the agent's full name.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setFormError("Enter a valid email address.");
    if (password.length < 8) return setFormError("Password must be at least 8 characters.");

    setSubmitting(true);
    try {
      await adminApi.createStaffUser({
        name: name.trim(),
        email: email.trim(),
        password,
        role: "AGENT",
        phone: phone.trim() || undefined,
        homeZoneId: homeZoneId || undefined,
      });
      reset();
      onCreated();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not create agent.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!submitting) {
          reset();
          onClose();
        }
      }}
      title="Add delivery agent"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit} loading={submitting} disabled={submitting}>
            Create agent
          </Button>
        </>
      }
    >
      {formError && (
        <Alert tone="danger" title="Couldn't create agent">
          {formError}
        </Alert>
      )}
      <div className="admin-panel-list">
        <Input label="Full name" value={name} onChange={(e) => setName(e.target.value)} required />
        <Input
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Input
          label="Temporary password"
          type="password"
          hint="At least 8 characters. Share this with the agent securely."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <Input label="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Select
          label="Home zone (optional)"
          value={homeZoneId}
          onChange={(e) => setHomeZoneId(e.target.value)}
        >
          <option value="">No home zone</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.name} ({z.code})
            </option>
          ))}
        </Select>
      </div>
    </Dialog>
  );
}
