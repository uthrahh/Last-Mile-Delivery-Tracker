import { ReactNode } from "react";
import "./Alert.css";

export type AlertTone = "info" | "success" | "warning" | "danger";

const ICON: Record<AlertTone, ReactNode> = {
  info: (
    <path d="M8 7v4.5M8 5.2v.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  ),
  success: (
    <path d="M4.5 8.2l2.2 2.2L11.5 5.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  ),
  warning: (
    <path d="M8 6v3M8 11.2v.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  ),
  danger: (
    <path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  ),
};

export function Alert({
  tone = "info",
  title,
  children,
}: {
  tone?: AlertTone;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className={`alert alert--${tone}`} role={tone === "danger" ? "alert" : "status"}>
      <svg className="alert__icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.3" fill="none" />
        {ICON[tone]}
      </svg>
      <div className="alert__content">
        <p className="alert__title">{title}</p>
        {children && <div className="alert__body">{children}</div>}
      </div>
    </div>
  );
}
