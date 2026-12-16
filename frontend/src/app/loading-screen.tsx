type LoadingScreenProps = {
  title: string;
  description: string;
};

export function LoadingScreen({ title, description }: LoadingScreenProps) {
  return <div className="pw">
    <div className="flag" aria-hidden="true" />
    <main className="pw-wrap flex-1 items-center justify-center text-center" role="status" aria-live="polite" aria-busy="true">
      <span className="spin" aria-hidden="true" />
      <h1 className="text-2xl">{title}</h1>
      <p className="muted m-0">{description}</p>
    </main>
  </div>;
}
