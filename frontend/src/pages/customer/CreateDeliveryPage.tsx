import { FormEvent, useRef, useState } from "react";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Input, Select } from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { ordersApi, pricingApi, QuoteRequest, QuoteResult } from "../../lib/apiClient";
import { useNavigate } from "../../router/Router";
import { customerOrderPaths } from "../../router/routes";
import { PageContainer, PageHeader } from "../../components/ui";
import { formatCurrency, ZONE_RELATION_LABEL } from "./customer.utils";
import "./CreateDeliveryPage.css";

interface FormState {
  pickupAddress: string;
  dropAddress: string;
  pickupPincode: string;
  dropPincode: string;
  lengthCm: string;
  breadthCm: string;
  heightCm: string;
  actualWeightKg: string;
  orderType: "B2C" | "B2B";
  paymentType: "PREPAID" | "COD";
}

type FieldErrors = Partial<Record<keyof FormState, string>>;

const INITIAL: FormState = {
  pickupAddress: "",
  dropAddress: "",
  pickupPincode: "",
  dropPincode: "",
  lengthCm: "",
  breadthCm: "",
  heightCm: "",
  actualWeightKg: "",
  orderType: "B2C",
  paymentType: "PREPAID",
};

const PINCODE_RE = /^\d{4,10}$/;

/** Validates everything the price preview needs. Address fields aren't
 * required for a quote, so they're validated separately at submit time. */
function validateQuoteFields(form: FormState): FieldErrors {
  const errors: FieldErrors = {};

  if (!form.pickupPincode.trim()) errors.pickupPincode = "Pickup pincode is required.";
  else if (!PINCODE_RE.test(form.pickupPincode.trim())) errors.pickupPincode = "Enter a valid pincode (digits only).";

  if (!form.dropPincode.trim()) errors.dropPincode = "Drop pincode is required.";
  else if (!PINCODE_RE.test(form.dropPincode.trim())) errors.dropPincode = "Enter a valid pincode (digits only).";

  if (!(Number(form.lengthCm) > 0)) errors.lengthCm = "Enter a length greater than 0.";
  if (!(Number(form.breadthCm) > 0)) errors.breadthCm = "Enter a breadth greater than 0.";
  if (!(Number(form.heightCm) > 0)) errors.heightCm = "Enter a height greater than 0.";
  if (!(Number(form.actualWeightKg) > 0)) errors.actualWeightKg = "Enter a weight greater than 0.";

  return errors;
}

function validateAddressFields(form: FormState): FieldErrors {
  const errors: FieldErrors = {};
  if (form.pickupAddress.trim().length < 5) errors.pickupAddress = "Enter a full pickup address (at least 5 characters).";
  if (form.dropAddress.trim().length < 5) errors.dropAddress = "Enter a full drop address (at least 5 characters).";
  return errors;
}

function toQuoteRequest(form: FormState): QuoteRequest {
  return {
    pickupPincode: form.pickupPincode.trim(),
    dropPincode: form.dropPincode.trim(),
    lengthCm: Number(form.lengthCm),
    breadthCm: Number(form.breadthCm),
    heightCm: Number(form.heightCm),
    actualWeightKg: Number(form.actualWeightKg),
    orderType: form.orderType,
    paymentType: form.paymentType,
  };
}

function quoteKey(req: QuoteRequest): string {
  return JSON.stringify(req);
}

/** Turns a pricing-quote failure into a message that names the actual
 * problem (unmapped pincode vs. no rate card configured) instead of a
 * generic "something went wrong". */
function describeQuoteError(err: unknown): { title: string; message: string } {
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return {
        title: "Zone not available",
        message: "One of these pincodes isn't mapped to a delivery zone yet, so we can't price this route. Double-check the pincodes or try a different address.",
      };
    }
    if (err.status === 422) {
      return {
        title: "No rate card for this combination",
        message: err.message || "There's no active pricing rule for this order type and zone combination yet.",
      };
    }
    return { title: "Couldn't calculate price", message: err.message };
  }
  return {
    title: "Couldn't calculate price",
    message: "Something went wrong while pricing this delivery. Please try again.",
  };
}

function describeSubmitError(err: unknown): { title: string; message: string } {
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return {
        title: "Zone not available",
        message: "One of these pincodes isn't mapped to a delivery zone. Please check the pickup and drop pincodes.",
      };
    }
    if (err.status === 422) {
      return { title: "Couldn't create delivery", message: err.message };
    }
    if (err.status === 401) {
      return { title: "You've been signed out", message: "Please sign in again to create this delivery." };
    }
    return { title: "Couldn't create delivery", message: err.message };
  }
  return {
    title: "Couldn't create delivery",
    message: "Something went wrong while creating this delivery. Please try again.",
  };
}

export function CreateDeliveryPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(INITIAL);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [quotedKey, setQuotedKey] = useState<string | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<{ title: string; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{ title: string; message: string } | null>(null);

  // Guards against a double-click firing two in-flight requests before
  // React re-renders the disabled button — state alone can lag one tick.
  const previewInFlight = useRef(false);
  const submitInFlight = useRef(false);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  }

  const quoteFieldErrors = validateQuoteFields(form);
  const isQuoteInputValid = Object.keys(quoteFieldErrors).length === 0;
  const request = isQuoteInputValid ? toQuoteRequest(form) : null;
  const isQuoteStale = !request || quoteKey(request) !== quotedKey;

  async function handlePreview() {
    if (previewInFlight.current || quoteLoading) return;

    const errors = validateQuoteFields(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      setQuoteError(null);
      return;
    }
    if (!request) return;

    previewInFlight.current = true;
    setQuoteLoading(true);
    setQuoteError(null);
    try {
      const result = await pricingApi.quote(request);
      setQuote(result);
      setQuotedKey(quoteKey(request));
    } catch (err) {
      setQuote(null);
      setQuotedKey(null);
      setQuoteError(describeQuoteError(err));
    } finally {
      setQuoteLoading(false);
      previewInFlight.current = false;
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitInFlight.current || submitting) return;

    const addressErrors = validateAddressFields(form);
    const quoteErrors = validateQuoteFields(form);
    const allErrors = { ...quoteErrors, ...addressErrors };
    if (Object.keys(allErrors).length > 0) {
      setFieldErrors(allErrors);
      setSubmitError({ title: "Check the highlighted fields", message: "A few fields need fixing before this delivery can be created." });
      return;
    }
    if (!request || isQuoteStale) {
      setSubmitError({
        title: "Refresh the price preview",
        message: "The details changed since the last price preview — get a fresh preview before confirming.",
      });
      return;
    }

    submitInFlight.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await ordersApi.create({
        ...request,
        pickupAddress: form.pickupAddress.trim(),
        dropAddress: form.dropAddress.trim(),
        autoAssign: true,
      });
      navigate(customerOrderPaths.confirmation(result.order.id));
      // Deliberately leave submitInFlight/submitting as-is: we're
      // navigating away, so re-enabling the form would just let a user
      // resubmit during the transition.
    } catch (err) {
      setSubmitError(describeSubmitError(err));
      setSubmitting(false);
      submitInFlight.current = false;
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Create a delivery"
        description="Enter pickup, drop and package details. The price is calculated by the pricing engine — not estimated on this screen."
      />

      <div className="create-delivery">
        <form className="create-delivery__form" onSubmit={handleSubmit}>
          <Card>
            <CardHeader title="Pickup & drop" />
            <CardBody className="create-delivery__grid">
              <Input
                label="Pickup address"
                required
                minLength={5}
                value={form.pickupAddress}
                onChange={(e) => update("pickupAddress", e.target.value)}
                placeholder="12 Anna Nagar 2nd Ave"
                error={fieldErrors.pickupAddress}
              />
              <Input
                label="Pickup pincode"
                required
                inputMode="numeric"
                value={form.pickupPincode}
                onChange={(e) => update("pickupPincode", e.target.value)}
                placeholder="600040"
                error={fieldErrors.pickupPincode}
              />
              <Input
                label="Drop address"
                required
                minLength={5}
                value={form.dropAddress}
                onChange={(e) => update("dropAddress", e.target.value)}
                placeholder="45 Perambur High Rd"
                error={fieldErrors.dropAddress}
              />
              <Input
                label="Drop pincode"
                required
                inputMode="numeric"
                value={form.dropPincode}
                onChange={(e) => update("dropPincode", e.target.value)}
                placeholder="600011"
                error={fieldErrors.dropPincode}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Package details" />
            <CardBody className="create-delivery__grid">
              <Input
                label="Length (cm)"
                type="number"
                min={0.1}
                step="0.1"
                required
                value={form.lengthCm}
                onChange={(e) => update("lengthCm", e.target.value)}
                error={fieldErrors.lengthCm}
              />
              <Input
                label="Breadth (cm)"
                type="number"
                min={0.1}
                step="0.1"
                required
                value={form.breadthCm}
                onChange={(e) => update("breadthCm", e.target.value)}
                error={fieldErrors.breadthCm}
              />
              <Input
                label="Height (cm)"
                type="number"
                min={0.1}
                step="0.1"
                required
                value={form.heightCm}
                onChange={(e) => update("heightCm", e.target.value)}
                error={fieldErrors.heightCm}
              />
              <Input
                label="Actual weight (kg)"
                type="number"
                min={0.01}
                step="0.01"
                required
                value={form.actualWeightKg}
                onChange={(e) => update("actualWeightKg", e.target.value)}
                error={fieldErrors.actualWeightKg}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Order type & payment" />
            <CardBody className="create-delivery__grid">
              <Select
                label="Order type"
                value={form.orderType}
                onChange={(e) => update("orderType", e.target.value as FormState["orderType"])}
              >
                <option value="B2C">B2C — Business to customer</option>
                <option value="B2B">B2B — Business to business</option>
              </Select>
              <Select
                label="Payment type"
                value={form.paymentType}
                onChange={(e) => update("paymentType", e.target.value as FormState["paymentType"])}
              >
                <option value="PREPAID">Prepaid</option>
                <option value="COD">Cash on delivery</option>
              </Select>
            </CardBody>
          </Card>

          {submitError && (
            <Alert tone="danger" title={submitError.title}>
              {submitError.message}
            </Alert>
          )}

          <div className="create-delivery__actions">
            <Button type="button" variant="secondary" onClick={handlePreview} loading={quoteLoading}>
              {quote && !isQuoteStale ? "Refresh price preview" : "Get price preview"}
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              disabled={!quote || isQuoteStale || submitting}
            >
              Confirm & create delivery
            </Button>
          </div>
          {quote && isQuoteStale && (
            <p className="create-delivery__stale-note" role="status">
              You changed the details above — refresh the price preview before confirming.
            </p>
          )}
        </form>

        <aside className="create-delivery__preview">
          <Card>
            <CardHeader title="Price preview" subtitle="Calculated by the backend pricing engine" />
            <CardBody aria-live="polite">
              {quoteError && (
                <Alert tone="danger" title={quoteError.title}>
                  {quoteError.message}
                </Alert>
              )}

              {quoteLoading && (
                <p className="create-delivery__preview-empty" role="status">
                  Calculating price…
                </p>
              )}

              {!quote && !quoteError && !quoteLoading && (
                <p className="create-delivery__preview-empty">
                  Fill in the form and click “Get price preview” to see the backend-calculated charge before you
                  confirm.
                </p>
              )}

              {quote && (
                <div className="create-delivery__quote">
                  <div className="create-delivery__quote-total">
                    <span>Total charge</span>
                    <strong>{formatCurrency(quote.totalCharge)}</strong>
                  </div>

                  <dl className="create-delivery__quote-list">
                    <div>
                      <dt>Pickup zone</dt>
                      <dd>
                        {quote.pickup.area} · {quote.pickup.zone}
                      </dd>
                    </div>
                    <div>
                      <dt>Drop zone</dt>
                      <dd>
                        {quote.drop.area} · {quote.drop.zone}
                      </dd>
                    </div>
                    <div>
                      <dt>Zone relation</dt>
                      <dd>
                        <Badge tone={quote.zoneRelation === "INTRA_ZONE" ? "info" : "primary"}>
                          {ZONE_RELATION_LABEL[quote.zoneRelation]}
                        </Badge>
                      </dd>
                    </div>
                    <div>
                      <dt>Volumetric weight</dt>
                      <dd>{quote.volumetricWeightKg.toFixed(2)} kg</dd>
                    </div>
                    <div>
                      <dt>Chargeable weight</dt>
                      <dd>{quote.chargeableWeightKg.toFixed(2)} kg</dd>
                    </div>
                    <div>
                      <dt>Rate card</dt>
                      <dd>{quote.rateCardName}</dd>
                    </div>
                  </dl>

                  <div className="create-delivery__breakdown">
                    <div className="create-delivery__breakdown-row">
                      <span>Base charge</span>
                      <span>{formatCurrency(quote.breakdown.baseCharge)}</span>
                    </div>
                    <div className="create-delivery__breakdown-row">
                      <span>Weight charge</span>
                      <span>{formatCurrency(quote.breakdown.weightCharge)}</span>
                    </div>
                    <div className="create-delivery__breakdown-row">
                      <span>COD surcharge</span>
                      <span>{formatCurrency(quote.breakdown.codSurcharge)}</span>
                    </div>
                    <div className="create-delivery__breakdown-row create-delivery__breakdown-row--total">
                      <span>Final charge</span>
                      <span>{formatCurrency(quote.totalCharge)}</span>
                    </div>
                  </div>
                </div>
              )}
            </CardBody>
          </Card>
        </aside>
      </div>
    </PageContainer>
  );
}
