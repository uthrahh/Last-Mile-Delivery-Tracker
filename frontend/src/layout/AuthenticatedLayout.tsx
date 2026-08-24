import { ReactNode, useEffect, useState } from "react";
import { AppShell, Header } from "../components/ui";
import { Breadcrumbs } from "../components/shell/Breadcrumbs";
import { Icon } from "../components/shell/Icon";
import { NotificationsMenu } from "../components/shell/NotificationsMenu";
import { SidebarNav } from "../components/shell/SidebarNav";
import { UserMenu } from "../components/shell/UserMenu";
import { useAuth } from "../context/AuthContext";
import { useLocation } from "../router/Router";
import { roleLabel } from "../router/routes";
import "./AuthenticatedLayout.css";

export function AuthenticatedLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Close the drawer on route change so it never lingers open after nav.
  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  if (!user) return null;

  const accountPath = `${user.role === "CUSTOMER" ? "/customer" : user.role === "AGENT" ? "/agent" : "/admin"}/account`;

  return (
    <AppShell
      header={
        <Header
          productName="Delivery Platform"
          roleLabel={roleLabel[user.role]}
          menuButton={
            <button
              type="button"
              className="mobile-nav-toggle"
              aria-label="Open navigation"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
            >
              <Icon name="menu" size={18} />
            </button>
          }
          actions={
            <>
              <NotificationsMenu />
              <UserMenu user={user} accountPath={accountPath} onLogout={logout} />
            </>
          }
        />
      }
      sidebar={
        <div className="desktop-sidebar">
          <SidebarNav role={user.role} />
        </div>
      }
    >
      {mobileNavOpen && (
        <div className="mobile-nav-overlay" onClick={() => setMobileNavOpen(false)}>
          <div className="mobile-nav-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-nav-drawer__header">
              <span className="mobile-nav-drawer__title">Menu</span>
              <button
                type="button"
                className="mobile-nav-toggle"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <SidebarNav role={user.role} onNavigate={() => setMobileNavOpen(false)} />
          </div>
        </div>
      )}

      <div className="page-scaffold">
        <Breadcrumbs role={user.role} />
        {children}
      </div>
    </AppShell>
  );
}
