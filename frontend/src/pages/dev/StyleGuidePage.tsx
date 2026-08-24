import { useState } from "react";
import {
  AppShell,
  Header,
  Sidebar,
  NavSection,
  NavItem,
  PageContainer,
  PageHeader,
  Card,
  CardHeader,
  CardBody,
  Button,
  Badge,
  StatusBadge,
  OrderStatus,
  Input,
  Select,
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  Alert,
  Dialog,
  Dropdown,
  Tabs,
  Spinner,
  SkeletonTableRows,
  EmptyState,
  ErrorState,
} from "../../components/ui";

const STATUSES: OrderStatus[] = [
  "CREATED",
  "PICKED_UP",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "FAILED",
  "CANCELLED",
];

export function StyleGuidePage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [tab, setTab] = useState("colors");

  return (
    <AppShell
      header={<Header productName="Delivery Platform" roleLabel="Design system" />}
      sidebar={
        <Sidebar>
          <NavSection label="Style guide">
            <NavItem label="Overview" active />
            <NavItem label="Components" />
          </NavSection>
        </Sidebar>
      }
    >
      <PageContainer>
        <PageHeader
          title="Design system"
          description="Reusable visual primitives for the customer, agent, and admin shells."
          action={<Button onClick={() => setDialogOpen(true)}>Open dialog</Button>}
        />

        <Tabs
          items={[
            { key: "colors", label: "Foundations" },
            { key: "components", label: "Components" },
            { key: "states", label: "States" },
          ]}
          activeKey={tab}
          onChange={setTab}
        />

        {tab === "colors" && (
          <>
            <Card>
              <CardHeader title="Typography" subtitle="IBM Plex Sans (UI) / IBM Plex Mono (data)" />
              <CardBody style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <h1 style={{ fontSize: "var(--text-2xl)" }}>Page title 28</h1>
                <h2 style={{ fontSize: "var(--text-xl)" }}>Section title 22</h2>
                <h3 style={{ fontSize: "var(--text-lg)" }}>Card title 18</h3>
                <p style={{ fontSize: "var(--text-base)" }}>Body text 14 — default UI copy.</p>
                <p className="mono" style={{ fontSize: "var(--text-sm)" }}>ORD-2026-004821 · mono for operational data</p>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Color" subtitle="Semantic tones" />
              <CardBody style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                {(["neutral", "primary", "success", "warning", "danger", "info"] as const).map((tone) => (
                  <Badge key={tone} tone={tone}>{tone}</Badge>
                ))}
              </CardBody>
            </Card>
          </>
        )}

        {tab === "components" && (
          <>
            <Card>
              <CardHeader title="Buttons" />
              <CardBody style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <Button variant="primary">Primary</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">Danger</Button>
                <Button loading>Loading</Button>
                <Button disabled>Disabled</Button>
                <Button size="sm">Small</Button>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Order status" subtitle="Fixed vocabulary mirroring the backend status machine" />
              <CardBody style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                {STATUSES.map((s) => (
                  <StatusBadge key={s} status={s} />
                ))}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Form fields" />
              <CardBody style={{ display: "flex", gap: 16, flexWrap: "wrap", maxWidth: 480 }}>
                <Input label="Order number" placeholder="ORD-2026-004821" />
                <Input label="Contact email" error="Enter a valid email address" defaultValue="not-an-email" />
                <Select label="Zone">
                  <option>North zone</option>
                  <option>South zone</option>
                </Select>
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Orders"
                subtitle="Table primitive"
                action={
                  <Dropdown
                    trigger={<Button variant="secondary" size="sm">Actions ▾</Button>}
                    items={[
                      { label: "Export CSV", onSelect: () => {} },
                      { label: "Archive", onSelect: () => {}, danger: true },
                    ]}
                  />
                }
              />
              <Table>
                <THead>
                  <TR>
                    <TH>Order</TH>
                    <TH>Customer</TH>
                    <TH>Status</TH>
                    <TH align="right">Weight (kg)</TH>
                  </TR>
                </THead>
                <TBody>
                  <TR>
                    <TD numeric>ORD-2026-004821</TD>
                    <TD>Meridian Retail Co.</TD>
                    <TD><StatusBadge status="IN_TRANSIT" /></TD>
                    <TD align="right" numeric>4.20</TD>
                  </TR>
                  <TR>
                    <TD numeric>ORD-2026-004822</TD>
                    <TD>A. Fernandes</TD>
                    <TD><StatusBadge status="DELIVERED" /></TD>
                    <TD align="right" numeric>1.05</TD>
                  </TR>
                </TBody>
              </Table>
            </Card>

            <Card>
              <CardHeader title="Alerts" />
              <CardBody style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <Alert tone="info" title="Assignment pending">This order hasn't been assigned to an agent yet.</Alert>
                <Alert tone="success" title="Delivered" />
                <Alert tone="warning" title="Reschedule requested">The customer asked to move the delivery window.</Alert>
                <Alert tone="danger" title="Delivery failed">Recipient unavailable after two attempts.</Alert>
              </CardBody>
            </Card>
          </>
        )}

        {tab === "states" && (
          <>
            <Card>
              <CardHeader title="Loading" />
              <CardBody style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <Spinner />
                <div style={{ flex: 1 }}>
                  <SkeletonTableRows rows={3} cols={4} />
                </div>
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Empty" />
              <CardBody>
                <EmptyState title="No orders yet" description="Orders will appear here once a customer books a delivery." />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Error" />
              <CardBody>
                <ErrorState description="Couldn't load orders. Check your connection and try again." action={<Button variant="secondary" size="sm">Retry</Button>} />
              </CardBody>
            </Card>
          </>
        )}
      </PageContainer>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Confirm cancellation"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>Keep order</Button>
            <Button variant="danger" onClick={() => setDialogOpen(false)}>Cancel order</Button>
          </>
        }
      >
        This cancels the delivery and notifies the assigned agent. This can't be undone.
      </Dialog>
    </AppShell>
  );
}
