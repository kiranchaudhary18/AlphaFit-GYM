import type { HTMLAttributes } from "react";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  variant?: "default" | "featured" | "dark";
};

const variants = {
  default: "border border-border-brand bg-surface text-charcoal",
  featured: "border border-slate-blue bg-slate-blue text-fog",
  dark: "border border-charcoal bg-charcoal text-fog",
};

export function Card({
  children,
  className = "",
  variant = "default",
  ...props
}: CardProps) {
  return (
    <div
      className={`rounded-card p-5 sm:p-6 ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
