import { HTMLAttributes, ReactNode, ThHTMLAttributes, TdHTMLAttributes } from "react";
import "./Table.css";

export function Table({ children, className, ...rest }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="table-scroll">
      <table className={["table", className].filter(Boolean).join(" ")} {...rest}>
        {children}
      </table>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return <thead>{children}</thead>;
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody>{children}</tbody>;
}

export function TR({ children, ...rest }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr {...rest}>{children}</tr>;
}

export function TH({
  children,
  align = "left",
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center" }) {
  return (
    <th scope="col" style={{ textAlign: align }} {...rest}>
      {children}
    </th>
  );
}

export function TD({
  children,
  align = "left",
  numeric = false,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center"; numeric?: boolean }) {
  return (
    <td className={numeric ? "mono" : undefined} style={{ textAlign: align }} {...rest}>
      {children}
    </td>
  );
}
