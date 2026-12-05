"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
  closeLabel?: string;
};

export function Dialog({
  children,
  className = "",
  closeLabel = "Close dialog",
  description,
  footer,
  onOpenChange,
  open,
  title,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      aria-describedby={description ? descriptionId : undefined}
      aria-labelledby={titleId}
      className={`m-auto max-h-[min(90dvh,48rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-dialog border border-border-brand bg-fog p-0 text-charcoal shadow-dialog backdrop:bg-charcoal/60 backdrop:backdrop-blur-[2px] ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        onOpenChange(false);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
      onClose={() => onOpenChange(false)}
      ref={dialogRef}
    >
      <div className="flex items-start justify-between gap-6 border-b border-border-brand px-5 py-4 sm:px-6">
        <div className="grid gap-1">
          <h2 className="text-heading-lg" id={titleId}>
            {title}
          </h2>
          {description ? (
            <p className="text-sm text-text-secondary" id={descriptionId}>
              {description}
            </p>
          ) : null}
        </div>
        <Button
          aria-label={closeLabel}
          className="-mr-2 -mt-2 shrink-0"
          onClick={() => onOpenChange(false)}
          size="sm"
          variant="ghost"
        >
          <X aria-hidden="true" className="size-5" />
        </Button>
      </div>
      {children !== undefined ? (
        <div className="px-5 py-5 sm:px-6">{children}</div>
      ) : null}
      {footer ? (
        <footer className="flex flex-wrap justify-end gap-3 border-t border-border-brand px-5 py-4 sm:px-6">
          {footer}
        </footer>
      ) : null}
    </dialog>
  );
}
