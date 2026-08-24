import { ReactNode } from "react";
import "./AppShell.css";

export function AppShell({
  header,
  sidebar,
  children,
}: {
  header: ReactNode;
  sidebar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="app-shell">
      {header}
      <div className="app-shell__body">
        {sidebar}
        <main className="app-shell__main">{children}</main>
      </div>
    </div>
  );
}
