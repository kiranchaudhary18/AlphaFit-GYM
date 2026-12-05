import { useId, type SelectHTMLAttributes } from "react";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  error?: string;
  hint?: string;
};

export function Select({
  children,
  className = "",
  error,
  hint,
  id,
  label,
  ...props
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const errorId = `${selectId}-error`;
  const hintId = `${selectId}-hint`;

  return (
    <div className="grid gap-1.5">
      {label ? (
        <label className="text-sm font-semibold text-charcoal" htmlFor={selectId}>
          {label}
        </label>
      ) : null}
      <select
        aria-describedby={[hint ? hintId : null, error ? errorId : null]
          .filter(Boolean)
          .join(" ") || undefined}
        aria-invalid={Boolean(error)}
        className={`transition-interactive min-h-11 w-full rounded-control border border-border-brand bg-fog px-3 py-2 text-base text-charcoal outline-none focus:border-slate-blue focus:ring-2 focus:ring-slate-blue/20 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
        id={selectId}
        suppressHydrationWarning
        {...props}
      >
        {children}
      </select>
      {hint ? (
        <p className="text-sm text-text-secondary" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="text-sm font-medium text-charcoal" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
