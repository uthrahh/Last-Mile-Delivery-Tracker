import { NotFoundPage } from "../NotFoundPage";
import { useLocation } from "../../router/Router";
import { paths } from "../../router/routes";
import { AdminOrderDetailPage } from "./AdminOrderDetailPage";
import { AdminOrdersListPage } from "./AdminOrdersListPage";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function AdminOrdersRoute() {
  const { pathname } = useLocation();

  if (pathname === paths.adminOrders) {
    return <AdminOrdersListPage />;
  }

  const segments = pathname.replace(/^\/admin\/orders\/?/, "").split("/").filter(Boolean);
  const [id] = segments;

  if (id && UUID_RE.test(id)) {
    return <AdminOrderDetailPage orderId={id} />;
  }

  return <NotFoundPage />;
}
