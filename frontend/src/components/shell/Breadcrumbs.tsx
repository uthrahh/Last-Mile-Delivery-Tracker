import { Role } from "../../lib/apiClient";
import { Link, useLocation } from "../../router/Router";
import { labelForPath, roleHome } from "../../router/routes";
import { Icon } from "./Icon";
import "./Breadcrumbs.css";

/**
 * Shows a trail only when it adds information beyond the page itself —
 * i.e. when the current path is nested below the role's home. On a
 * top-level nav page (Orders, Deliveries, ...) the sidebar already makes
 * location obvious, so no crumb is rendered there.
 */
export function Breadcrumbs({ role }: { role: Role }) {
  const { pathname } = useLocation();
  const home = roleHome[role];

  if (pathname === home) return null;

  const segments = pathname.slice(home.length).split("/").filter(Boolean);
  if (segments.length === 0) return null;

  const trail = segments.map((_, i) => {
    const path = `${home}/${segments.slice(0, i + 1).join("/")}`;
    return { path, label: labelForPath(path, role) };
  });

  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <ol>
        <li>
          <Link to={home}>Overview</Link>
        </li>
        {trail.map((crumb, i) => (
          <li key={crumb.path}>
            <Icon name="chevron-right" size={12} />
            {i === trail.length - 1 ? (
              <span aria-current="page">{crumb.label}</span>
            ) : (
              <Link to={crumb.path}>{crumb.label}</Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
