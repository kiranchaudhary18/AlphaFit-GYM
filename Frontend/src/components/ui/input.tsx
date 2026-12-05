import {
  useId,
  type HTMLInputTypeAttribute,
  type InputHTMLAttributes,
} from "react";

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  type?: HTMLInputTypeAttribute | "phone";
  label?: string;
  error?: string;
  hint?: string;
};

export function Input({
  className = "",
  error,
  hint,
  id,
  label,
  type = "text",
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  return (
    <div className="grid gap-1.5">
      {label ? (
        <label className="text-sm font-semibold text-charcoal" htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      <input
        aria-describedby={[hint ? hintId : null, error ? errorId : null]
          .filter(Boolean)
          .join(" ") || undefined}
        aria-invalid={Boolean(error)}
        className={`transition-interactive min-h-11 w-full rounded-control border border-border-brand bg-fog px-3 py-2 text-base text-charcoal outline-none placeholder:text-text-secondary focus:border-slate-blue focus:ring-2 focus:ring-slate-blue/20 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
        id={inputId}
        suppressHydrationWarning
        type={type === "phone" ? "tel" : type}
        {...props}
      />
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
