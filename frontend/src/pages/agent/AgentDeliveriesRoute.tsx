import { NotFoundPage } from "../NotFoundPage";
import { useLocation } from "../../router/Router";
import { paths } from "../../router/routes";
import { AgentDeliveriesListPage } from "./AgentDeliveriesListPage";
import { AgentDeliveryDetailPage } from "./AgentDeliveryDetailPage";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `/agent/deliveries` is a single wildcard route (see CustomerOrdersRoute for
 * the same pattern) because the app's minimal router has no `:id` param
 * matching — this resolver parses the trailing segment itself.
 */
export function AgentDeliveriesRoute() {
  const { pathname } = useLocation();

  if (pathname === paths.agentDeliveries) {
    return <AgentDeliveriesListPage />;
  }

  const segments = pathname.replace(/^\/agent\/deliveries\/?/, "").split("/").filter(Boolean);
  const [id] = segments;

  if (id && UUID_RE.test(id) && segments.length === 1) {
    return <AgentDeliveryDetailPage orderId={id} />;
  }

  return <NotFoundPage />;
}
