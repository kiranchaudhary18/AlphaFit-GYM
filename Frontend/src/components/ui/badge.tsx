import type { HTMLAttributes } from "react";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: "default" | "primary" | "aloe" | "dark" | "outline";
};

const variants = {
  default: "border border-border-brand bg-surface-raised text-charcoal",
  primary: "border border-slate-blue bg-slate-blue text-fog",
  aloe: "border border-aloe bg-surface text-charcoal",
  dark: "border border-charcoal bg-charcoal text-fog",
  outline: "border border-border-strong bg-transparent text-charcoal",
};

export function Badge({
  children,
  className = "",
  variant = "default",
  ...props
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold leading-4 ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}
