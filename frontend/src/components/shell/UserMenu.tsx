import { Dropdown } from "../ui";
import { AuthUser } from "../../lib/apiClient";
import { useNavigate } from "../../router/Router";
import { Icon } from "./Icon";
import "./UserMenu.css";

export function UserMenu({
  user,
  accountPath,
  onLogout,
}: {
  user: AuthUser;
  accountPath: string;
  onLogout: () => void;
}) {
  const navigate = useNavigate();
  const initials = user.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <Dropdown
      trigger={
        <span className="user-menu__trigger">
          <span className="user-menu__avatar" aria-hidden="true">
            {initials || "?"}
          </span>
          <span className="user-menu__name">{user.name}</span>
          <Icon name="chevron-down" size={12} />
        </span>
      }
      items={[
        { label: "Account", onSelect: () => navigate(accountPath) },
        { label: "Log out", onSelect: onLogout, danger: true },
      ]}
    />
  );
}
