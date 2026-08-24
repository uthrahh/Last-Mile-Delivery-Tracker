import { ReactNode } from "react";
import "./StateScreen.css";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="state-screen">
      <svg className="state-screen__icon" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <rect x="5" y="9" width="22" height="16" rx="1.5" stroke="currentColor" strokeWidth="1.5" fill="none" />
        <path d="M5 13h22" stroke="currentColor" strokeWidth="1.5" />
        <path d="M11 18h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <p className="state-screen__title">{title}</p>
      {description && <p className="state-screen__description">{description}</p>}
      {action && <div className="state-screen__action">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description,
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="state-screen state-screen--error">
      <svg className="state-screen__icon" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="11" stroke="currentColor" strokeWidth="1.5" fill="none" />
        <path d="M16 10v7M16 21v.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <p className="state-screen__title">{title}</p>
      {description && <p className="state-screen__description">{description}</p>}
      {action && <div className="state-screen__action">{action}</div>}
    </div>
  );
}
