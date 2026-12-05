type ErrorMessageProps = {
  message?: string | null;
};

export function ErrorMessage({ message }: ErrorMessageProps) {
  if (!message) return null;

  return (
    <p
      aria-live="assertive"
      className="rounded-control border border-border-strong bg-surface-raised px-3 py-2 text-sm font-medium text-charcoal"
      role="alert"
    >
      {message}
    </p>
  );
}
