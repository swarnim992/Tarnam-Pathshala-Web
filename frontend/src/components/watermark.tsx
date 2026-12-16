/** Very faint lotus line-art behind page content. */
export function Watermark() {
  const petals = [-80, -60, -40, -20, 0, 20, 40, 60, 80];
  return <svg className="pw-wm" viewBox="0 0 300 300" aria-hidden="true" focusable="false"><g fill="none" stroke="#8A5A12" strokeWidth="2.4" strokeLinecap="round">
    {petals.map((angle) => <path key={angle} transform={`rotate(${angle} 150 250)`} d="M150 250C118 200 118 140 150 80C182 140 182 200 150 250Z" />)}
    <path d="M60 262c30-14 150-14 180 0M90 276c20-8 100-8 120 0" />
  </g></svg>;
}
