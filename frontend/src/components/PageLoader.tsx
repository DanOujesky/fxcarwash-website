/** Full-screen black loader with the brand spinner (used while auth resolves). */
function PageLoader({ label = "Načítání" }: { label?: string }) {
  return (
    <div className="page-loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true"></span>
      <span>{label}…</span>
    </div>
  );
}

export default PageLoader;
