export function TeacherContentLoading({ label }: { label: string }) {
  return <section className="teacher-content-loading" role="status" aria-live="polite" aria-busy="true" aria-label={`Loading ${label}`}>
    <span className="teacher-content-spinner" aria-hidden="true" />
    <div className="teacher-content-skeleton">
      <span className="teacher-skeleton-line teacher-skeleton-short" />
      <span className="teacher-skeleton-line teacher-skeleton-medium" />
      <span className="teacher-skeleton-line teacher-skeleton-full" />
      <span className="teacher-skeleton-line teacher-skeleton-full" />
      <span className="teacher-skeleton-line teacher-skeleton-full" />
    </div>
  </section>;
}
