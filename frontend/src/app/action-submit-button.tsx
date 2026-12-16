"use client";

import { useFormStatus } from "react-dom";

export function ActionSubmitButton({
  children,
  pendingLabel,
  className,
  disabled = false,
}: {
  children: React.ReactNode;
  pendingLabel: string;
  className: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  const isPending = pending || disabled;

  return (
    <button type="submit" className={className} disabled={isPending} aria-busy={pending}>
      {pending && <span className="mr-2 inline-block size-3 animate-spin rounded-full border-2 border-current border-r-transparent align-[-2px]" aria-hidden="true" />}
      {pending ? pendingLabel : children}
    </button>
  );
}
