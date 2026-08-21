"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface Props {
  open: boolean;
  /** Small uppercase eyebrow above the title. */
  label?: string;
  title: string;
  children: ReactNode;
  confirmText: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Registration ticks, the way corners are marked on a plotted drawing. */
function CornerTicks() {
  const arm = "absolute bg-bp-accent/40";
  return (
    <>
      <span className={`${arm} top-0 left-0 h-px w-3`} />
      <span className={`${arm} top-0 left-0 h-3 w-px`} />
      <span className={`${arm} top-0 right-0 h-px w-3`} />
      <span className={`${arm} top-0 right-0 h-3 w-px`} />
      <span className={`${arm} bottom-0 left-0 h-px w-3`} />
      <span className={`${arm} bottom-0 left-0 h-3 w-px`} />
      <span className={`${arm} right-0 bottom-0 h-px w-3`} />
      <span className={`${arm} right-0 bottom-0 h-3 w-px`} />
    </>
  );
}

/**
 * Blueprint-styled replacement for window.confirm — a callout pinned to the
 * drawing rather than a generic centred card.
 *
 * Neither button is filled: this dialog only appears when the app is advising
 * against something, so nothing here should look like a call to action. The
 * safe choice simply carries the accent border and holds focus.
 */
export default function ConfirmDialog({
  open,
  label,
  title,
  children,
  confirmText,
  cancelText = "CANCEL",
  onConfirm,
  onCancel,
}: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelRef.current?.focus();

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(4, 8, 11, 0.86)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="border-bp-line relative w-full max-w-[440px] border"
        style={{ background: "var(--color-bp-bg)" }}
      >
        <CornerTicks />

        <div className="px-6 pt-5 pb-6">
          {label && (
            <p className="text-bp-danger text-[10px] font-semibold tracking-[0.24em] uppercase">
              {label}
            </p>
          )}

          <h2 className="text-bp-text mt-2 text-[17px] leading-snug font-medium">
            {title}
          </h2>

          <div className="border-bp-line-soft mt-4 border-t pt-4 text-[13px]">
            {children}
          </div>

          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button
              className="bp-btn bp-btn-danger"
              onClick={onConfirm}
              type="button"
            >
              {confirmText}
            </button>
            <button
              ref={cancelRef}
              className="bp-btn border-bp-accent text-bp-accent"
              onClick={onCancel}
              type="button"
            >
              {cancelText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
