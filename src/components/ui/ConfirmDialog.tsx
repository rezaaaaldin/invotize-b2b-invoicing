"use client";

import { AlertTriangle } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
}

/**
 * Accessible destructive confirmation modal (modern-web-guidance: dialog).
 * Places initial focus on the safe Cancel action to prevent accidental confirmation.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Delete",
  busy = false,
}: ConfirmDialogProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={title}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-[#eccac5] bg-[#faeeec] p-4 text-xs leading-relaxed text-[#8d3528]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{description}</p>
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="rounded-full bg-[#8d3528] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-[#742a1f] disabled:opacity-50"
          >
            {busy ? "Deleting..." : confirmLabel}
          </button>
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={onClose}
            className="rounded-full border border-black/[0.1] bg-white px-5 py-2.5 text-xs font-medium text-[#111214] transition hover:bg-[#f5f6f8]"
          >
            Cancel
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
