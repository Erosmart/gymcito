import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useBackToClose } from '../hooks/useBackToClose';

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
    if (!open) return;
    // El foco entra a la hoja y al cerrar vuelve a donde estaba (teclado y lector de pantalla).
    const before = document.activeElement as HTMLElement | null;
    if (!panelRef.current?.contains(before)) panelRef.current?.focus({ preventScroll: true });
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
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
