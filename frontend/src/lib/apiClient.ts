/**
 * Small fetch wrapper for the versioned REST API.
 *
 * Scope note: auth (login/register/me/refresh) plus the customer-facing
 * pricing and orders endpoints are implemented here. Agent/admin-only
 * endpoints are intentionally not called here — those belong to screens
 * that aren't in scope yet (see FRONTEND_IMPLEMENTATION_PLAN.md).
 */

export type Role = "CUSTOMER" | "AGENT" | "ADMIN";

export interface AuthUser {
  id: string;
  role: Role;
  email: string;
  name: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL ?? "/api/v1";

const ACCESS_TOKEN_KEY = "delivery.accessToken";
const REFRESH_TOKEN_KEY = "delivery.refreshToken";

export const tokenStorage = {
  getAccessToken: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  set: (accessToken: string, refreshToken: string) => {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  clear: () => {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const SESSION_EXPIRED_EVENT = "auth:session-expired";
const SESSION_EXPIRED_FLAG_KEY = "delivery.sessionExpired";

/** Clears local tokens and tells the rest of the app (AuthContext) that the
 * session is gone, so guarded routes redirect to /login instead of every
 * screen independently showing a raw 401. */
function handleSessionExpired() {
  tokenStorage.clear();
  try {
    sessionStorage.setItem(SESSION_EXPIRED_FLAG_KEY, "1");
  } catch {
    // sessionStorage can throw in locked-down environments — non-fatal.
  }
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

/** True once, then clears itself — for the login page to show a one-time notice. */
export function consumeSessionExpiredFlag(): boolean {
  try {
    const flagged = sessionStorage.getItem(SESSION_EXPIRED_FLAG_KEY) === "1";
    if (flagged) sessionStorage.removeItem(SESSION_EXPIRED_FLAG_KEY);
    return flagged;
  } catch {
    return false;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean; // attach Authorization header (default true)
  /** internal — prevents infinite refresh loops */
  _isRetry?: boolean;
}

async function parseErrorBody(res: Response): Promise<{ message: string; code?: string }> {
  try {
    const data = await res.json();
    return { message: data?.error?.message ?? res.statusText, code: data?.error?.code };
  } catch {
    return { message: res.statusText };
  }
}

let refreshPromise: Promise<boolean> | null = null;

/** Attempts a single token refresh, de-duped across concurrent 401s. */
async function refreshTokens(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refreshToken = tokenStorage.getRefreshToken();
      if (!refreshToken) return false;
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return false;
        const data: AuthResponse = await res.json();
        tokenStorage.set(data.accessToken, data.refreshToken);
        return true;
      } catch {
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, auth = true, _isRetry = false } = options;

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth) {
    const token = tokenStorage.getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    // Network failure (offline, DNS, CORS, server unreachable) never
    // reaches the server, so there's no error body to parse — normalize
    // it into the same ApiError shape everything else already handles.
    throw new ApiError(0, "Couldn't reach the server. Check your connection and try again.");
  }

  if (res.status === 401 && auth && !_isRetry) {
    const refreshed = await refreshTokens();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, _isRetry: true });
    }
    handleSessionExpired();
  } else if (res.status === 401 && auth && _isRetry) {
    handleSessionExpired();
  }

  if (!res.ok) {
    const { message, code } = await parseErrorBody(res);
    throw new ApiError(res.status, message, code);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export type OrderStatus =
  | "CREATED"
  | "PICKED_UP"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "FAILED"
  | "CANCELLED";

export type OrderType = "B2B" | "B2C";
export type PaymentType = "PREPAID" | "COD";
export type ZoneRelation = "INTRA_ZONE" | "INTER_ZONE";

export interface ZoneRef {
  id: string;
  name: string;
  code: string;
}

export interface AreaRef {
  id: string;
  name: string;
  pincode: string;
  zone: ZoneRef;
}

export interface OrderPricingRecord {
  id: string;
  orderId: string;
  chargeableWeightKg: number;
  baseCharge: number;
  weightCharge: number;
  codSurcharge: number;
  totalCharge: number;
  rateCardSnapshot: { name?: string } & Record<string, unknown>;
  codRuleSnapshot: Record<string, unknown> | null;
  isCurrent: boolean;
  createdAt: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  customerId: string;
  pickupAddress: string;
  dropAddress: string;
  pickupArea: AreaRef;
  dropArea: AreaRef;
  zoneRelation: ZoneRelation;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
  actualWeightKg: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  orderType: OrderType;
  paymentType: PaymentType;
  status: OrderStatus;
  currentAgentId: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
  pricings?: OrderPricingRecord[];
}

export interface TrackingEvent {
  id: string;
  orderId: string;
  deliveryAttemptId: string | null;
  previousStatus: OrderStatus | null;
  newStatus: OrderStatus;
  actorId: string;
  actorRole: Role;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  lat: number | null;
  lng: number | null;
  createdAt: string;
}

export interface QuoteRequest {
  pickupPincode: string;
  dropPincode: string;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
  actualWeightKg: number;
  orderType: OrderType;
  paymentType: PaymentType;
}

export interface QuoteResult {
  pickup: { area: string; zone: string };
  drop: { area: string; zone: string };
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  zoneRelation: ZoneRelation;
  breakdown: { baseCharge: number; weightCharge: number; codSurcharge: number };
  totalCharge: number;
  rateCardName: string;
}

export interface CreateOrderInput extends QuoteRequest {
  pickupAddress: string;
  dropAddress: string;
  autoAssign?: boolean;
}

export interface CreateOrderResponse {
  order: OrderRecord;
  timeline: TrackingEvent[];
  assignmentInfo: { agentId: string; reason: string } | null;
  pricing: QuoteResult & Record<string, unknown>;
}

export interface OrderDetailResponse {
  order: OrderRecord;
  timeline: TrackingEvent[];
}

export interface ListOrdersParams {
  status?: OrderStatus;
  orderType?: OrderType;
  paymentType?: PaymentType;
  page?: number;
  pageSize?: number;
  sortBy?: "createdAt" | "updatedAt";
  sortOrder?: "asc" | "desc";
}

export interface ListOrdersResponse {
  data: OrderRecord[];
  total: number;
  page: number;
  pageSize: number;
}

function toQueryString(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, String(value));
  });
  const s = search.toString();
  return s ? `?${s}` : "";
}

export const pricingApi = {
  quote: (input: QuoteRequest) => apiRequest<QuoteResult>("/pricing/quote", { method: "POST", body: input }),
};

export const ordersApi = {
  create: (input: CreateOrderInput) =>
    apiRequest<CreateOrderResponse>("/orders", {
      method: "POST",
      body: { ...input, autoAssign: input.autoAssign ?? true },
    }),
  list: (params: ListOrdersParams = {}) =>
    apiRequest<ListOrdersResponse>(`/orders${toQueryString({ ...params })}`),
  get: (id: string) => apiRequest<OrderDetailResponse>(`/orders/${id}`),
  cancel: (id: string, reason: string) =>
    apiRequest<{ orderId: string; status: OrderStatus }>(`/orders/${id}/cancel`, {
      method: "POST",
      body: { reason },
    }),
  reschedule: (id: string, input: { requestedDate: string; reason?: string }) =>
    apiRequest<{ reschedule: unknown; newAssignment: unknown }>(`/orders/${id}/reschedule`, {
      method: "POST",
      body: input,
    }),
  listReschedules: (id: string) => apiRequest<unknown[]>(`/orders/${id}/reschedules`),
};

export const authApi = {
  login: (email: string, password: string) =>
    apiRequest<AuthResponse>("/auth/login", { method: "POST", body: { email, password }, auth: false }),
  register: (input: { name: string; email: string; password: string; phone?: string; defaultAddress?: unknown }) =>
    apiRequest<AuthResponse>("/auth/register", { method: "POST", body: input, auth: false }),
  me: () => apiRequest<{ user: AuthUser }>("/auth/me"),
};
