import { ReactNode } from "react";
import "./Sidebar.css";

export interface NavItemProps {
  label: string;
  icon?: ReactNode;
  active?: boolean;
  onClick?: () => void;
}

export function NavItem({ label, icon, active, onClick }: NavItemProps) {
  return (
    <button className={["nav-item", active && "nav-item--active"].filter(Boolean).join(" ")} onClick={onClick}>
      {icon && <span className="nav-item__icon">{icon}</span>}
      {label}
    </button>
  );
}

export function NavSection({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="nav-section">
      {label && <p className="nav-section__label">{label}</p>}
      <div className="nav-section__items">{children}</div>
    </div>
  );
}

export function Sidebar({ children }: { children: ReactNode }) {
  return (
    <aside className="sidebar">
      <nav className="sidebar__nav">{children}</nav>
    </aside>
  );
}
