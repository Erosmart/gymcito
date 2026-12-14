/**
 * Fondo decorativo fijo detrás de toda la app: manchas verdes difuminadas + brillo "liquid sheen".
 * Estático salvo una deriva lenta que se apaga con prefers-reduced-motion. Estilos en global.css.
 */
export function CrystalBackdrop() {
  return (
    <div className="crystal-backdrop" aria-hidden="true">
      <div className="crystal-blob crystal-blob-1" />
      <div className="crystal-blob crystal-blob-2" />
      <div className="crystal-blob crystal-blob-3" />
      <div className="crystal-blob crystal-blob-4" />
      <div className="liquid-sheen" />
    </div>
  );
}
