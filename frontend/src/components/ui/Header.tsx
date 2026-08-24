import { ReactNode } from "react";
import "./Header.css";

export function Header({
  productName,
  roleLabel,
  actions,
  menuButton,
}: {
  productName: string;
  roleLabel?: string;
  actions?: ReactNode;
  /** Optional leading control (e.g. a mobile nav toggle) rendered before the brand. */
  menuButton?: ReactNode;
}) {
  return (
    <header className="header">
      <div className="header__brand">
        {menuButton}
        <span className="header__mark" aria-hidden="true" />
        <span className="header__name">{productName}</span>
        {roleLabel && <span className="header__role">{roleLabel}</span>}
      </div>
      {actions && <div className="header__actions">{actions}</div>}
    </header>
  );
}
