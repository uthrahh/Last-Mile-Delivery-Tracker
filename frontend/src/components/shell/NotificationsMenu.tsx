import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import "./NotificationsMenu.css";

/**
 * Entry point only, per scope — this renders the bell button and an empty
 * panel. Wiring it to real notifications (unread counts, a feed, marking
 * read) is a follow-up, not part of the app shell.
 */
export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="notif" ref={rootRef}>
      <button
        type="button"
        className="notif__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Notifications"
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="bell" size={17} />
      </button>
      {open && (
        <div className="notif__panel" role="dialog" aria-label="Notifications">
          <div className="notif__header">
            <span>Notifications</span>
          </div>
          <div className="notif__empty">
            <p>You're all caught up.</p>
            <p className="notif__empty-hint">New updates about your orders will show up here.</p>
          </div>
        </div>
      )}
    </div>
  );
}
