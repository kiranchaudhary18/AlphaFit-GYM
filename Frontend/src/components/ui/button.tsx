import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
} from "react";

type ButtonStyleProps = {
  variant?: "primary" | "secondary" | "outline" | "outline-inverse" | "ghost";
  size?: "sm" | "md" | "lg";
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  ButtonStyleProps & {
  loading?: boolean;
  loadingLabel?: string;
};

type ButtonLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> &
  ButtonStyleProps & {
    href: string;
    children: ReactNode;
  };

const variants = {
  primary:
    "bg-button-primary text-button-primary-text hover:bg-charcoal focus-visible:outline-focus-ring",
  secondary:
    "bg-button-secondary text-button-secondary-text hover:bg-slate-blue focus-visible:outline-focus-ring",
  outline:
    "border border-border-strong bg-transparent text-slate-blue hover:bg-surface-raised focus-visible:outline-focus-ring",
  "outline-inverse":
    "border border-fog/70 bg-transparent text-fog hover:bg-fog hover:text-charcoal focus-visible:outline-fog",
  ghost:
    "text-text-primary hover:bg-surface-raised focus-visible:outline-focus-ring",
};

const sizes = {
  sm: "min-h-9 px-3 text-sm",
  md: "min-h-10 px-4 text-sm",
  lg: "min-h-12 px-5 text-base",
};

export function Button({
  children,
  className = "",
  disabled,
  loading = false,
  loadingLabel = "Loading",
  size = "md",
  type = "button",
  variant = "primary",
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      aria-busy={loading || undefined}
      className={`transition-interactive inline-flex items-center justify-center gap-2 rounded-control font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={isDisabled}
      suppressHydrationWarning
      type={type}
      {...props}
    >
      {loading ? (
        <>
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          <span>{loadingLabel}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function ButtonLink({
  children,
  className = "",
  size = "md",
  variant = "primary",
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      className={`transition-interactive inline-flex items-center justify-center gap-2 rounded-control font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </Link>
  );
}
