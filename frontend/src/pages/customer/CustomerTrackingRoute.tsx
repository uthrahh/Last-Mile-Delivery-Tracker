import { NotFoundPage } from "../NotFoundPage";
import { useLocation } from "../../router/Router";
import { paths } from "../../router/routes";
import { CustomerTrackingDetailPage } from "./CustomerTrackingDetailPage";
import { CustomerTrackingListPage } from "./CustomerTrackingListPage";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function CustomerTrackingRoute() {
  const { pathname } = useLocation();

  if (pathname === paths.customerTracking) {
    return <CustomerTrackingListPage />;
  }

  const segments = pathname.replace(/^\/customer\/tracking\/?/, "").split("/").filter(Boolean);
  const [id] = segments;

  if (id && UUID_RE.test(id)) {
    return <CustomerTrackingDetailPage orderId={id} />;
  }

  return <NotFoundPage />;
}
