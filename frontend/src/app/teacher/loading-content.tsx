export function TeacherContentLoading({ label }: { label: string }) {
  return <section className="flex items-center gap-3 py-6" role="status" aria-live="polite" aria-busy="true" aria-label={`Loading ${label}`}>
    <span className="spin" aria-hidden="true" />
    <span className="muted">…</span>
  </section>;
}
