/** A marigold with a rupee sign at its heart. The same drawing is in public/favicon.svg and the app icons. */
const PETAL = "M0 -16C-9 -24 -9.5 -43 0 -47C9.5 -43 9 -24 0 -16Z";
const turns = Array.from({ length: 12 }, (_, i) => i * 30);

export const Logo = () => (
  <strong className="logo">
    <svg viewBox="-50 -50 100 100" aria-hidden="true">
      <g className="petals-out">{turns.map((a) => <path key={a} d={PETAL} fill="#ff8200" transform={`rotate(${a})`} />)}</g>
      <g className="petals-in">{turns.map((a) => <path key={a} d={PETAL} fill={a % 60 ? "#ffb71b" : "#ffc94f"} transform={`rotate(${a + 15}) scale(.84)`} />)}</g>
      <circle r="23" fill="#fff" />
      <path className="rupee" d="M-9 -12H10M-9 -4.5H10M-9 -12H-3C7 -12 7 3 -3 3H-9L5 14" />
    </svg>
    <span>Hisaab</span>
  </strong>
);
