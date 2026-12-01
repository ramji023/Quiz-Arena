import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";

// small modal for destructive actions (e.g. delete quiz)
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  pending = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  // close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 backdrop-blur-sm px-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onCancel}
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            className="bg-[#fbf9f0] rounded-2xl shadow-2xl p-8 max-w-md w-full"
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="confirm-title"
              className="font-logo-secondary text-2xl font-bold text-primary mb-3"
            >
              {title}
            </h3>
            <p className="text-[#504448] mb-8 leading-relaxed">{message}</p>
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                autoFocus
                onClick={onCancel}
                className="px-6 py-3 rounded-xl bg-[#f0eee5] text-primary font-bold text-sm hover:bg-[#e4e3da] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={onConfirm}
                className="px-6 py-3 rounded-xl bg-pink text-white font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-60"
              >
                {pending ? "Working..." : confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
