import type { ReactNode } from "react";

type EmptyStateProps = {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
};

export function EmptyState({
  action,
  description,
  icon,
  title,
}: EmptyStateProps) {
  return (
    <section
      aria-label={title}
      className="grid justify-items-center gap-3 rounded-card border border-dashed border-border-strong bg-surface px-6 py-10 text-center"
    >
      {icon ? (
        <span aria-hidden="true" className="text-aloe">
          {icon}
        </span>
      ) : null}
      <h2 className="text-heading-lg text-charcoal">{title}</h2>
      {description ? (
        <p className="max-w-lg text-text-secondary">{description}</p>
      ) : null}
      {action ? <div className="pt-2">{action}</div> : null}
    </section>
  );
}
