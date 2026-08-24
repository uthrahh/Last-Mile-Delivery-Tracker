import { NavItem, NavSection, Sidebar } from "../ui";
import { Role } from "../../lib/apiClient";
import { useLocation, useNavigate } from "../../router/Router";
import { matchPath } from "../../router/Router";
import { roleNav } from "../../router/routes";
import { Icon } from "./Icon";

export function SidebarNav({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  return (
    <Sidebar>
      <NavSection>
        {roleNav[role].map((item) => (
          <NavItem
            key={item.path}
            label={item.label}
            icon={<Icon name={item.icon} />}
            active={matchPath(`${item.path}/*`, pathname) || pathname === item.path}
            onClick={() => {
              navigate(item.path);
              onNavigate?.();
            }}
          />
        ))}
      </NavSection>
    </Sidebar>
  );
}
