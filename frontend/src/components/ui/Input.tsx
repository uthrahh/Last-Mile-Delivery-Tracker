import { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, forwardRef, useId } from "react";
import "./Input.css";

interface FieldWrapProps {
  label?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}

function FieldWrap({ label, hint, error, required, children }: FieldWrapProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="field">
      {label && (
        <label className="field__label" htmlFor={id}>
          {label}
          {required && <span className="field__required"> *</span>}
        </label>
      )}
      {children(id, describedBy)}
      {hint && !error && (
        <span className="field__hint" id={hintId}>
          {hint}
        </span>
      )}
      {error && (
        <span className="field__error" id={errorId} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, required, className, ...rest }, ref) => (
    <FieldWrap label={label} hint={hint} error={error} required={required}>
      {(id, describedBy) => (
        <input
          ref={ref}
          id={id}
          aria-describedby={describedBy}
          aria-invalid={!!error || undefined}
          required={required}
          className={["input", error && "input--error", className].filter(Boolean).join(" ")}
          {...rest}
        />
      )}
    </FieldWrap>
  )
);
Input.displayName = "Input";

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, hint, error, required, className, children, ...rest }, ref) => (
    <FieldWrap label={label} hint={hint} error={error} required={required}>
      {(id, describedBy) => (
        <div className="select-wrap">
          <select
            ref={ref}
            id={id}
            aria-describedby={describedBy}
            aria-invalid={!!error || undefined}
            required={required}
            className={["select", error && "input--error", className].filter(Boolean).join(" ")}
            {...rest}
          >
            {children}
          </select>
          <svg className="select-wrap__chevron" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
            <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}
    </FieldWrap>
  )
);
Select.displayName = "Select";
