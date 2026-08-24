import { NotFoundPage } from "../NotFoundPage";
import { useLocation } from "../../router/Router";
import { paths } from "../../router/routes";
import { CreateDeliveryPage } from "./CreateDeliveryPage";
import { CustomerOrderDetailPage } from "./CustomerOrderDetailPage";
import { CustomerOrdersListPage } from "./CustomerOrdersListPage";
import { OrderConfirmationPage } from "./OrderConfirmationPage";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function CustomerOrdersRoute() {
  const { pathname } = useLocation();

  if (pathname === paths.customerOrders) {
    return <CustomerOrdersListPage />;
  }
  if (pathname === paths.customerOrderNew) {
    return <CreateDeliveryPage />;
  }

  const segments = pathname.replace(/^\/customer\/orders\/?/, "").split("/").filter(Boolean);
  const [id, sub] = segments;

  if (id && UUID_RE.test(id) && !sub) {
    return <CustomerOrderDetailPage orderId={id} />;
  }
  if (id && UUID_RE.test(id) && sub === "confirmation") {
    return <OrderConfirmationPage orderId={id} />;
  }

  return <NotFoundPage />;
}
