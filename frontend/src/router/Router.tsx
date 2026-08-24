import {
  AnchorHTMLAttributes,
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

/**
 * Minimal, dependency-free client router.
 *
 * The design-system phase shipped with zero dependencies beyond
 * react/react-dom. Rather than pull in react-router-dom for what is,
 * at this stage, a handful of static and role-scoped paths, this
 * implements just enough of that API (useLocation, useNavigate, Link,
 * NavLink, Navigate, route matching with "/*" wildcards) to support the
 * app shell. If the real screens later need nested dynamic params,
 * data loaders, etc., swap this for react-router-dom — the hook shapes
 * here were kept deliberately close to it so that migration is a
 * search-and-replace, not a rewrite.
 */

interface LocationState {
  pathname: string;
}

interface RouterContextValue {
  location: LocationState;
  navigate: (to: string, opts?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function getPathname() {
  return window.location.pathname || "/";
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [pathname, setPathname] = useState(getPathname());

  useEffect(() => {
    const onPopState = () => setPathname(getPathname());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((to: string, opts?: { replace?: boolean }) => {
    if (opts?.replace) {
      window.history.replaceState({}, "", to);
    } else {
      window.history.pushState({}, "", to);
    }
    setPathname(getPathname());
    // Keyboard/skip-link users land back at the top on route change.
    window.scrollTo(0, 0);
  }, []);

  const value = useMemo<RouterContextValue>(
    () => ({ location: { pathname }, navigate }),
    [pathname, navigate]
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error("Router hooks must be used within <RouterProvider>");
  return ctx;
}

export function useLocation(): LocationState {
  return useRouter().location;
}

export function useNavigate() {
  return useRouter().navigate;
}

/** True if `pathname` matches `pattern`. Patterns may end in "/*" for a prefix match. */
export function matchPath(pattern: string, pathname: string): boolean {
  if (pattern.endsWith("/*")) {
    const base = pattern.slice(0, -2);
    return pathname === base || pathname.startsWith(base + "/");
  }
  return pathname === pattern;
}

export function Link({
  to,
  replace,
  className,
  children,
  onClick,
  ...rest
}: { to: string; replace?: boolean } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const navigate = useNavigate();
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(to, { replace });
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

export function NavLink({
  to,
  end = false,
  className,
  children,
}: {
  to: string;
  end?: boolean;
  className?: (active: boolean) => string;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const active = end ? pathname === to : matchPath(to.endsWith("/*") ? to : `${to}/*`, pathname) || pathname === to;
  return (
    <Link to={to} className={className ? className(active) : undefined} aria-current={active ? "page" : undefined}>
      {children}
    </Link>
  );
}

/** Declarative redirect — call during render, e.g. `<Navigate to="/login" replace />`. */
export function Navigate({ to, replace = true }: { to: string; replace?: boolean }) {
  const navigate = useNavigate();
  useEffect(() => {
    navigate(to, { replace });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to]);
  return null;
}

export interface RouteDef {
  path: string;
  element: ReactNode;
}

/** Renders the first RouteDef whose path matches the current location. */
export function Routes({ routes, notFound }: { routes: RouteDef[]; notFound: ReactNode }) {
  const { pathname } = useLocation();
  const match = routes.find((r) => matchPath(r.path, pathname));
  return <>{match ? match.element : notFound}</>;
}
