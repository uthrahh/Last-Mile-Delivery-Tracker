import { ReactNode } from "react";
import "./PublicLayout.css";

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="public-layout">
      <div className="public-layout__brand">
        <span className="public-layout__mark" aria-hidden="true" />
        <span>Delivery Platform</span>
      </div>
      <div className="public-layout__card">{children}</div>
    </div>
  );
}
