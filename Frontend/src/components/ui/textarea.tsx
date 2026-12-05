import { useId, type TextareaHTMLAttributes } from "react";

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  error?: string;
  hint?: string;
};

export function Textarea({
  className = "",
  error,
  hint,
  id,
  label,
  ...props
}: TextareaProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const errorId = `${textareaId}-error`;
  const hintId = `${textareaId}-hint`;

  return (
    <div className="grid gap-1.5">
      {label ? (
        <label className="text-sm font-semibold text-charcoal" htmlFor={textareaId}>
          {label}
        </label>
      ) : null}
      <textarea
        aria-describedby={[hint ? hintId : null, error ? errorId : null]
          .filter(Boolean)
          .join(" ") || undefined}
        aria-invalid={Boolean(error)}
        className={`transition-interactive min-h-28 w-full resize-y rounded-control border border-border-brand bg-fog px-3 py-2 text-base text-charcoal outline-none placeholder:text-text-secondary focus:border-slate-blue focus:ring-2 focus:ring-slate-blue/20 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
        id={textareaId}
        suppressHydrationWarning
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
