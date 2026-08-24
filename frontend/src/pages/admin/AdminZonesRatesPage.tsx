import { useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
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
  Tabs,
  TR,
} from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import {
  AreaRecord,
  CodRuleRecord,
  CodSurchargeType,
  OrderType,
  RateCardRecord,
  ZoneRecord,
  ZoneRelation,
  adminApi,
} from "../../lib/apiClient";
import { formatShortDate } from "./admin.utils";
import "./admin-shared.css";

type TabKey = "zones" | "areas" | "rate-cards" | "cod-rules";

export function AdminZonesRatesPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("zones");

  const [zones, setZones] = useState<ZoneRecord[] | null>(null);
  const [areas, setAreas] = useState<AreaRecord[] | null>(null);
  const [rateCards, setRateCards] = useState<RateCardRecord[] | null>(null);
  const [codRules, setCodRules] = useState<CodRuleRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([adminApi.listZones(), adminApi.listAreas(), adminApi.listRateCards(), adminApi.listCodRules()])
      .then(([z, a, rc, cr]) => {
        if (!cancelled) {
          setZones(z.data);
          setAreas(a.data);
          setRateCards(rc.data);
          setCodRules(cr.data);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load zones & rates.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const refresh = () => setReloadToken((t) => t + 1);

  return (
    <PageContainer>
      <PageHeader title="Zones & rate cards" description="Geography, pricing, and COD configuration." />

      <Tabs
        items={[
          { key: "zones", label: "Zones", count: zones?.length },
          { key: "areas", label: "Areas", count: areas?.length },
          { key: "rate-cards", label: "Rate cards", count: rateCards?.length },
          { key: "cod-rules", label: "COD rules", count: codRules?.length },
        ]}
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as TabKey)}
      />

      <div style={{ marginTop: "var(--space-5, 20px)" }}>
        {error && (
          <ErrorState
            title="Couldn't load this data"
            description={error}
            action={<Button onClick={refresh}>Retry</Button>}
          />
        )}

        {!error && loading && (
          <p className="admin-loading" role="status" aria-live="polite">
            Loading…
          </p>
        )}

        {!error && !loading && activeTab === "zones" && (
          <ZonesTab zones={zones ?? []} onCreated={refresh} />
        )}
        {!error && !loading && activeTab === "areas" && (
          <AreasTab areas={areas ?? []} zones={zones ?? []} onCreated={refresh} />
        )}
        {!error && !loading && activeTab === "rate-cards" && (
          <RateCardsTab rateCards={rateCards ?? []} onCreated={refresh} />
        )}
        {!error && !loading && activeTab === "cod-rules" && (
          <CodRulesTab codRules={codRules ?? []} onCreated={refresh} />
        )}
      </div>
    </PageContainer>
  );
}

// --- Zones -------------------------------------------------------------

function ZonesTab({ zones, onCreated }: { zones: ZoneRecord[]; onCreated: () => void }) {
  const [addOpen, setAddOpen] = useState(false);

  return (
    <Card>
      <CardHeader
        title="Zones"
        subtitle="Top-level geographic regions used for intra/inter-zone pricing."
        action={
          <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
            Add zone
          </Button>
        }
      />
      <CardBody>
        {zones.length === 0 ? (
          <EmptyState title="No zones yet" description="Create a zone before adding areas." />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Name</TH>
                <TH>Code</TH>
                <TH>Areas</TH>
                <TH>Status</TH>
                <TH align="right">Created</TH>
              </TR>
            </THead>
            <TBody>
              {zones.map((z) => (
                <TR key={z.id}>
                  <TD>{z.name}</TD>
                  <TD className="mono">{z.code}</TD>
                  <TD numeric>{z.areas?.length ?? 0}</TD>
                  <TD>
                    <Badge tone={z.isActive ? "success" : "neutral"}>{z.isActive ? "Active" : "Inactive"}</Badge>
                  </TD>
                  <TD align="right">{formatShortDate(z.createdAt)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </CardBody>

      <AddZoneDialog open={addOpen} onClose={() => setAddOpen(false)} onCreated={() => { setAddOpen(false); onCreated(); }} />
    </Card>
  );
}

function AddZoneDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function reset() {
    setName("");
    setCode("");
    setFormError(null);
  }

  async function handleSubmit() {
    setFormError(null);
    if (name.trim().length < 2) return setFormError("Enter a zone name.");
    if (code.trim().length < 2) return setFormError("Enter a short zone code (e.g. NORTH).");
    setSubmitting(true);
    try {
      await adminApi.createZone({ name: name.trim(), code: code.trim() });
      reset();
      onCreated();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not create zone.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => { if (!submitting) { reset(); onClose(); } }}
      title="Add zone"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} loading={submitting} disabled={submitting}>Create zone</Button>
        </>
      }
    >
      {formError && <Alert tone="danger" title="Couldn't create zone">{formError}</Alert>}
      <div className="admin-panel-list">
        <Input label="Zone name" value={name} onChange={(e) => setName(e.target.value)} required />
        <Input label="Zone code" hint="Short unique code, e.g. NORTH, WEST-1" value={code} onChange={(e) => setCode(e.target.value)} required />
      </div>
    </Dialog>
  );
}

// --- Areas -------------------------------------------------------------

function AreasTab({ areas, zones, onCreated }: { areas: AreaRecord[]; zones: ZoneRecord[]; onCreated: () => void }) {
  const [addOpen, setAddOpen] = useState(false);

  return (
    <Card>
      <CardHeader
        title="Areas"
        subtitle="Pincode-to-zone mappings used to resolve pickup and drop locations."
        action={
          <Button variant="primary" size="sm" onClick={() => setAddOpen(true)} disabled={zones.length === 0}>
            Add area
          </Button>
        }
      />
      <CardBody>
        {zones.length === 0 && <Alert tone="info" title="Create a zone first">Areas must belong to a zone.</Alert>}
        {areas.length === 0 ? (
          <EmptyState title="No areas yet" description="Areas map pincodes to zones for pricing and assignment." />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Name</TH>
                <TH>Pincode</TH>
                <TH>Zone</TH>
                <TH align="right">Created</TH>
              </TR>
            </THead>
            <TBody>
              {areas.map((a) => (
                <TR key={a.id}>
                  <TD>{a.name}</TD>
                  <TD className="mono">{a.pincode}</TD>
                  <TD>{a.zone.name}</TD>
                  <TD align="right">{formatShortDate(a.createdAt)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </CardBody>

      <AddAreaDialog
        open={addOpen}
        zones={zones}
        onClose={() => setAddOpen(false)}
        onCreated={() => { setAddOpen(false); onCreated(); }}
      />
    </Card>
  );
}

function AddAreaDialog({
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
  const [pincode, setPincode] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function reset() {
    setName("");
    setPincode("");
    setZoneId("");
    setLat("");
    setLng("");
    setFormError(null);
  }

  async function handleSubmit() {
    setFormError(null);
    if (name.trim().length < 2) return setFormError("Enter an area name.");
    if (pincode.trim().length < 3) return setFormError("Enter a valid pincode.");
    if (!zoneId) return setFormError("Choose a zone.");
    setSubmitting(true);
    try {
      await adminApi.createArea({
        name: name.trim(),
        pincode: pincode.trim(),
        zoneId,
        centroidLat: lat ? Number(lat) : undefined,
        centroidLng: lng ? Number(lng) : undefined,
      });
      reset();
      onCreated();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not create area.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => { if (!submitting) { reset(); onClose(); } }}
      title="Add area"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} loading={submitting} disabled={submitting}>Create area</Button>
        </>
      }
    >
      {formError && <Alert tone="danger" title="Couldn't create area">{formError}</Alert>}
      <div className="admin-panel-list">
        <Input label="Area name" value={name} onChange={(e) => setName(e.target.value)} required />
        <Input label="Pincode" value={pincode} onChange={(e) => setPincode(e.target.value)} required />
        <Select label="Zone" value={zoneId} onChange={(e) => setZoneId(e.target.value)} required>
          <option value="">Select a zone</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>{z.name} ({z.code})</option>
          ))}
        </Select>
        <div className="admin-field-row">
          <Input label="Centroid latitude (optional)" value={lat} onChange={(e) => setLat(e.target.value)} />
          <Input label="Centroid longitude (optional)" value={lng} onChange={(e) => setLng(e.target.value)} />
        </div>
      </div>
    </Dialog>
  );
}

// --- Rate cards ----------------------------------------------------------

function RateCardsTab({ rateCards, onCreated }: { rateCards: RateCardRecord[]; onCreated: () => void }) {
  const [addOpen, setAddOpen] = useState(false);

  return (
    <Card>
      <CardHeader
        title="Rate cards"
        subtitle="Pricing rules by order type and zone relation. Creating a new active card for the same combination retires the previous one."
        action={
          <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
            Add rate card
          </Button>
        }
      />
      <CardBody>
        {rateCards.length === 0 ? (
          <EmptyState title="No rate cards yet" description="Orders can't be priced until a rate card exists for each combination." />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Name</TH>
                <TH>Order type</TH>
                <TH>Zone relation</TH>
                <TH align="right">Base</TH>
                <TH align="right">Additional</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {rateCards.map((rc) => (
                <TR key={rc.id}>
                  <TD>{rc.name}</TD>
                  <TD>{rc.orderType}</TD>
                  <TD>{rc.zoneRelation === "INTRA_ZONE" ? "Intra-zone" : "Inter-zone"}</TD>
                  <TD numeric align="right">
                    ₹{rc.baseCharge} / {rc.baseWeightKg}kg
                  </TD>
                  <TD numeric align="right">
                    ₹{rc.additionalCharge} / {rc.additionalWeightStepKg}kg
                  </TD>
                  <TD>
                    <Badge tone={rc.isActive ? "success" : "neutral"}>{rc.isActive ? "Active" : "Retired"}</Badge>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </CardBody>

      <AddRateCardDialog open={addOpen} onClose={() => setAddOpen(false)} onCreated={() => { setAddOpen(false); onCreated(); }} />
    </Card>
  );
}

function AddRateCardDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [orderType, setOrderType] = useState<OrderType>("B2C");
  const [zoneRelation, setZoneRelation] = useState<ZoneRelation>("INTRA_ZONE");
  const [baseWeightKg, setBaseWeightKg] = useState("1");
  const [baseCharge, setBaseCharge] = useState("");
  const [additionalWeightStepKg, setAdditionalWeightStepKg] = useState("1");
  const [additionalCharge, setAdditionalCharge] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function reset() {
    setName("");
    setOrderType("B2C");
    setZoneRelation("INTRA_ZONE");
    setBaseWeightKg("1");
    setBaseCharge("");
    setAdditionalWeightStepKg("1");
    setAdditionalCharge("");
    setFormError(null);
  }

  async function handleSubmit() {
    setFormError(null);
    if (name.trim().length < 3) return setFormError("Enter a descriptive rate card name.");
    const bw = Number(baseWeightKg), bc = Number(baseCharge), aw = Number(additionalWeightStepKg), ac = Number(additionalCharge);
    if (!(bw > 0)) return setFormError("Base weight must be greater than 0.");
    if (!(bc >= 0)) return setFormError("Base charge must be 0 or more.");
    if (!(aw > 0)) return setFormError("Additional weight step must be greater than 0.");
    if (!(ac >= 0)) return setFormError("Additional charge must be 0 or more.");

    setSubmitting(true);
    try {
      await adminApi.createRateCard({
        name: name.trim(),
        orderType,
        zoneRelation,
        baseWeightKg: bw,
        baseCharge: bc,
        additionalWeightStepKg: aw,
        additionalCharge: ac,
      });
      reset();
      onCreated();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not create rate card.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => { if (!submitting) { reset(); onClose(); } }}
      title="Add rate card"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} loading={submitting} disabled={submitting}>Create rate card</Button>
        </>
      }
    >
      {formError && <Alert tone="danger" title="Couldn't create rate card">{formError}</Alert>}
      <div className="admin-panel-list">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <div className="admin-field-row">
          <Select label="Order type" value={orderType} onChange={(e) => setOrderType(e.target.value as OrderType)}>
            <option value="B2C">B2C</option>
            <option value="B2B">B2B</option>
          </Select>
          <Select label="Zone relation" value={zoneRelation} onChange={(e) => setZoneRelation(e.target.value as ZoneRelation)}>
            <option value="INTRA_ZONE">Intra-zone</option>
            <option value="INTER_ZONE">Inter-zone</option>
          </Select>
        </div>
        <div className="admin-field-row">
          <Input label="Base weight (kg)" value={baseWeightKg} onChange={(e) => setBaseWeightKg(e.target.value)} required />
          <Input label="Base charge (₹)" value={baseCharge} onChange={(e) => setBaseCharge(e.target.value)} required />
        </div>
        <div className="admin-field-row">
          <Input label="Additional step (kg)" value={additionalWeightStepKg} onChange={(e) => setAdditionalWeightStepKg(e.target.value)} required />
          <Input label="Additional charge (₹)" value={additionalCharge} onChange={(e) => setAdditionalCharge(e.target.value)} required />
        </div>
      </div>
    </Dialog>
  );
}

// --- COD rules -----------------------------------------------------------

function CodRulesTab({ codRules, onCreated }: { codRules: CodRuleRecord[]; onCreated: () => void }) {
  const [addOpen, setAddOpen] = useState(false);

  return (
    <Card>
      <CardHeader
        title="COD rules"
        subtitle="Cash-on-delivery surcharge configuration. Only one rule is active at a time."
        action={
          <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
            Add COD rule
          </Button>
        }
      />
      <CardBody>
        {codRules.length === 0 ? (
          <EmptyState title="No COD rules yet" description="COD orders will be priced with no surcharge until a rule exists." />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Name</TH>
                <TH>Type</TH>
                <TH align="right">Value</TH>
                <TH align="right">Min</TH>
                <TH align="right">Max</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {codRules.map((cr) => (
                <TR key={cr.id}>
                  <TD>{cr.name}</TD>
                  <TD>{cr.surchargeType === "FLAT" ? "Flat" : "Percentage"}</TD>
                  <TD numeric align="right">
                    {cr.surchargeType === "FLAT" ? `₹${cr.value}` : `${cr.value}%`}
                  </TD>
                  <TD numeric align="right">₹{cr.minCharge}</TD>
                  <TD numeric align="right">{cr.maxCharge != null ? `₹${cr.maxCharge}` : "—"}</TD>
                  <TD>
                    <Badge tone={cr.isActive ? "success" : "neutral"}>{cr.isActive ? "Active" : "Retired"}</Badge>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </CardBody>

      <AddCodRuleDialog open={addOpen} onClose={() => setAddOpen(false)} onCreated={() => { setAddOpen(false); onCreated(); }} />
    </Card>
  );
}

function AddCodRuleDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [surchargeType, setSurchargeType] = useState<CodSurchargeType>("FLAT");
  const [value, setValue] = useState("");
  const [minCharge, setMinCharge] = useState("0");
  const [maxCharge, setMaxCharge] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function reset() {
    setName("");
    setSurchargeType("FLAT");
    setValue("");
    setMinCharge("0");
    setMaxCharge("");
    setFormError(null);
  }

  async function handleSubmit() {
    setFormError(null);
    if (name.trim().length < 3) return setFormError("Enter a descriptive rule name.");
    const v = Number(value);
    if (!(v >= 0)) return setFormError("Value must be 0 or more.");
    setSubmitting(true);
    try {
      await adminApi.createCodRule({
        name: name.trim(),
        surchargeType,
        value: v,
        minCharge: minCharge ? Number(minCharge) : 0,
        maxCharge: maxCharge ? Number(maxCharge) : undefined,
      });
      reset();
      onCreated();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not create COD rule.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => { if (!submitting) { reset(); onClose(); } }}
      title="Add COD rule"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} loading={submitting} disabled={submitting}>Create rule</Button>
        </>
      }
    >
      {formError && <Alert tone="danger" title="Couldn't create COD rule">{formError}</Alert>}
      <div className="admin-panel-list">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <Select label="Surcharge type" value={surchargeType} onChange={(e) => setSurchargeType(e.target.value as CodSurchargeType)}>
          <option value="FLAT">Flat amount</option>
          <option value="PERCENTAGE">Percentage of order value</option>
        </Select>
        <Input
          label={surchargeType === "FLAT" ? "Flat surcharge (₹)" : "Surcharge (%)"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required
        />
        <div className="admin-field-row">
          <Input label="Minimum charge (₹)" value={minCharge} onChange={(e) => setMinCharge(e.target.value)} />
          <Input label="Maximum charge (₹, optional)" value={maxCharge} onChange={(e) => setMaxCharge(e.target.value)} />
        </div>
      </div>
    </Dialog>
  );
}
