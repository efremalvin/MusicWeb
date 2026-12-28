import React, { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  className?: string;
  /** Optional ID of an existing heading element inside `children` to bind `aria-labelledby`. */
  labelledBy?: string;
  /** Optional outer fixed positioning wrapper classes (used when `backdropClassName !== null`). */
  containerClassName?: string;
  /** Backdrop classes, or `null` for full-screen dialogs that render their own surface. */
  backdropClassName?: string | null;
  /** Whether clicking the backdrop closes the dialog (default: `true`). */
  closeOnBackdrop?: boolean;
  /** Keeps portal mounted during CSS exit transitions after `open` turns `false`. */
  keepMounted?: boolean;
  /** Initial focus target when opened: `"first"` control (default) or `"panel"` container. */
  initialFocus?: "first" | "panel";
  panelStyle?: React.CSSProperties;
  onPanelMouseMove?: React.MouseEventHandler<HTMLDivElement>;
}

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/** Tracks open modals in stacking order so Escape & Tab trapping only act on the topmost dialog. */
const activeModalStack: symbol[] = [];
let lockedBodyCount = 0;
let previousBodyOverflow = "";

function isTopmostModal(id: symbol): boolean {
  return activeModalStack.length > 0 && activeModalStack[activeModalStack.length - 1] === id;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => {
    if (el.hasAttribute("disabled") || el.getAttribute("aria-hidden") === "true") {
      return false;
    }
    if (el.closest("[aria-hidden='true']")) {
      return false;
    }
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") {
      return false;
    }
    return el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0;
  });
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  children,
  className = "",
  labelledBy,
  containerClassName = "fixed inset-0 z-[70] flex items-center justify-center p-4",
  backdropClassName = "bg-black/50 backdrop-blur-xs",
  closeOnBackdrop = true,
  keepMounted = false,
  initialFocus = "first",
  panelStyle,
  onPanelMouseMove,
}) => {
  const autoTitleId = useId();
  const resolvedLabelId = labelledBy ?? autoTitleId;

  const instanceIdRef = useRef<symbol | null>(null);
  if (!instanceIdRef.current) {
    instanceIdRef.current = Symbol(title);
  }

  const panelRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || typeof document === "undefined") return;

    const modalId = instanceIdRef.current!;
    const activeEl = document.activeElement;
    restoreFocusRef.current = activeEl instanceof HTMLElement ? activeEl : null;

    activeModalStack.push(modalId);

    if (lockedBodyCount === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    lockedBodyCount += 1;

    // Move initial focus inside the dialog on next frame
    const focusRaf = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel || !isTopmostModal(modalId)) return;
      if (panel.contains(document.activeElement)) return;

      const autoTarget = panel.querySelector<HTMLElement>("[autofocus], [data-autofocus]");
      if (autoTarget) {
        autoTarget.focus({ preventScroll: true });
        return;
      }

      if (initialFocus === "first") {
        const focusables = getFocusableElements(panel);
        if (focusables.length > 0) {
          focusables[0].focus({ preventScroll: true });
          return;
        }
      }
      panel.focus({ preventScroll: true });
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isTopmostModal(modalId) || e.defaultPrevented) return;

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === "Tab") {
        const panel = panelRef.current;
        if (!panel) return;
        const focusables = getFocusableElements(panel);
        if (focusables.length === 0) {
          e.preventDefault();
          panel.focus({ preventScroll: true });
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const current = document.activeElement as HTMLElement | null;
        const inside = current ? panel.contains(current) : false;

        if (e.shiftKey) {
          if (!inside || current === first || current === panel) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (!inside || current === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(focusRaf);
      window.removeEventListener("keydown", handleKeyDown);

      const idx = activeModalStack.lastIndexOf(modalId);
      if (idx !== -1) {
        activeModalStack.splice(idx, 1);
      }

      lockedBodyCount = Math.max(0, lockedBodyCount - 1);
      if (lockedBodyCount === 0) {
        document.body.style.overflow = previousBodyOverflow;
      }

      const targetToRestore = restoreFocusRef.current;
      restoreFocusRef.current = null;
      if (targetToRestore && targetToRestore.isConnected) {
        window.requestAnimationFrame(() => {
          if (targetToRestore.isConnected) {
            targetToRestore.focus({ preventScroll: true });
          }
        });
      }
    };
  }, [open, initialFocus]);

  if ((!open && !keepMounted) || typeof document === "undefined") {
    return null;
  }

  const dialogPanel = (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal={open ? "true" : undefined}
      aria-hidden={!open ? "true" : undefined}
      aria-labelledby={resolvedLabelId}
      tabIndex={-1}
      style={{ overscrollBehavior: "contain", ...panelStyle }}
      onMouseMove={onPanelMouseMove}
      className={`outline-none ${className}`}
    >
      {!labelledBy && (
        <h2 id={autoTitleId} className="sr-only">
          {title}
        </h2>
      )}
      {children}
    </div>
  );

  if (backdropClassName === null) {
    return createPortal(dialogPanel, document.body);
  }

  return createPortal(
    <div
      className={containerClassName}
      style={{ overscrollBehavior: "contain" }}
      aria-hidden={!open ? "true" : undefined}
    >
      <div
        className={`absolute inset-0 ${backdropClassName}`}
        style={{ overscrollBehavior: "contain" }}
        onClick={closeOnBackdrop ? onClose : undefined}
      />
      {dialogPanel}
    </div>,
    document.body
  );
};
