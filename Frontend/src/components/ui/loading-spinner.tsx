type LoadingSpinnerProps = {
  label?: string;
  size?: "sm" | "md" | "lg";
};

const sizes = {
  sm: "size-4 border-2",
  md: "size-6 border-2",
  lg: "size-8 border-[3px]",
};

export function LoadingSpinner({
  label = "Loading",
  size = "md",
}: LoadingSpinnerProps) {
  return (
    <span
      aria-label={label}
      className={`inline-block animate-spin rounded-full border-aloe/30 border-t-slate-blue motion-reduce:animate-none ${sizes[size]}`}
      role="status"
    />
  );
}
