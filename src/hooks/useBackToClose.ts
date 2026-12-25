import { useEffect, useRef } from 'react';

/**
 * El botón "atrás" del teléfono cierra la hoja abierta en vez de salir de la app.
 *
 * Hay una sola entrada extra en el historial mientras haya algo abierto. Se agrega o se quita en
 * un paso aparte (setTimeout) para que cerrar una hoja y abrir otra en el mismo toque no choque.
 */
const open: { close: () => void }[] = [];
let hasEntry = false;
let ignorePop = false;
let scheduled = false;

function reconcile() {
  if (scheduled) return;
  scheduled = true;
  window.setTimeout(() => {
    scheduled = false;
    if (ignorePop) return; // el historial está volviendo: se revisa al terminar
    if (open.length > 0 && !hasEntry) {
      window.history.pushState({ gymcitoSheet: true }, '');
      hasEntry = true;
    } else if (open.length === 0 && hasEntry) {
      hasEntry = false;
      ignorePop = true;
      window.history.back();
    }
  }, 0);
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (ignorePop) {
      ignorePop = false;
      // Se abrió otra hoja mientras el historial volvía.
      reconcile();
      return;
    }
    if (!hasEntry) return;
    hasEntry = false;
    open[open.length - 1]?.close();
    reconcile();
  });
}

export function useBackToClose(isOpen: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!isOpen) return;
    const entry = { close: () => onCloseRef.current() };
    open.push(entry);
    reconcile();
    return () => {
      open.splice(open.indexOf(entry), 1);
      reconcile();
    };
  }, [isOpen]);
}
