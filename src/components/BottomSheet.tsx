import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useBackToClose } from '../hooks/useBackToClose';

/** Hojas abiertas, de abajo hacia arriba: el teclado le habla solo a la de más arriba. */
const openPanels: HTMLElement[] = [];

const FOCUSABLE = 'button, a[href], input, select, textarea, [tabindex="0"]';

interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Texto accesible del botón de cerrar (traducido por la pantalla). */
  closeLabel?: string;
}

export function BottomSheet({
  open,
  title,
  onClose,
  children,
  closeLabel = 'Cerrar',
}: BottomSheetProps) {
  useBackToClose(open, onClose);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    // El foco entra a la hoja y al cerrar vuelve a donde estaba (teclado y lector de pantalla).
    const before = document.activeElement as HTMLElement | null;
    if (!panel.contains(before)) panel.focus({ preventScroll: true });
    openPanels.push(panel);
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (openPanels[openPanels.length - 1] !== panel) return;
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key !== 'Tab') return;
      // Tab da la vuelta dentro de la hoja en vez de irse a la pantalla de atrás.
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => !el.hasAttribute('disabled') && el.offsetParent !== null
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !panel.contains(active);
      if (e.shiftKey ? outside || active === first || active === panel : outside || active === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      openPanels.splice(openPanels.indexOf(panel), 1);
      if (openPanels.length === 0) document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={panelRef} tabIndex={-1} className="sheet-panel" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h3 className="sheet-title">{title}</h3>
          <button
            type="button"
            className="btn btn-sm btn-glass"
            onClick={onClose}
            aria-label={closeLabel}
          >
            <X size={18} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
