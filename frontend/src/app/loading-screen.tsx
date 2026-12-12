type LoadingScreenProps = {
  title: string;
  description: string;
};

export function LoadingScreen({ title, description }: LoadingScreenProps) {
  return (
    <main className="workspace-loading" role="status" aria-live="polite" aria-busy="true">
      <div className="loading-brand" aria-label="Tarnam Pathshala">
        <span className="loading-brand-mark">T</span>
        <span><strong>tarnam</strong><small>PATHSHALA</small></span>
      </div>
      <section className="loading-card">
        <div className="loading-heading">
          <span className="loading-spinner" aria-hidden="true" />
          <div>
            <p className="loading-eyebrow">JUST A MOMENT</p>
            <h1>{title}</h1>
            <p className="loading-description">{description}</p>
          </div>
        </div>
        <div className="loading-preview" aria-hidden="true">
          <span className="loading-line loading-line-wide" />
          <span className="loading-line loading-line-medium" />
          <span className="loading-line loading-line-short" />
        </div>
      </section>
      <p className="loading-footnote">Your learning space is on its way.</p>
    </main>
  );
}
