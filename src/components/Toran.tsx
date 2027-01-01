/** Marigold garland over the header, like the toran hung over a shop door. */
const SWAGS = 22;
const ARC = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
  const x = 15 * i + 7.5;
  return { x, y: 9 + 24 * (1 - ((x - 60) / 60) ** 2) };
});

export const Toran = () => (
  <div className="toran" aria-hidden="true">
    <svg width="0" height="0">
      {(["gold", "orange"] as const).map((c) => (
        <symbol key={c} id={`flower-${c}`} viewBox="-12 -12 24 24">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <circle key={a} cx="0" cy="-7" r="4.6" transform={`rotate(${a})`} className={`${c} petal`} />)}
          <circle r="6.6" className={`${c} inner`} /><circle r="2.8" className={`${c} eye`} />
        </symbol>
      ))}
    </svg>
    {Array.from({ length: SWAGS }, (_, s) => (
      <svg key={s} className="swag" viewBox="0 0 120 84">
        {ARC.map(({ x, y }, i) => <use key={i} href={`#flower-${i % 2 ? "orange" : "gold"}`} x={x - 10} y={y - 10} width="20" height="20" />)}
        <g className="strand" style={{ animationDelay: `${-(s * 1.7) % 5}s` }}>
          <path d="M0 4V56" className="thread" />
          <path d="M0 52C-9 60-8 72 0 82C8 72 9 60 0 52Z" className="leaf" /><path d="M0 56V78" className="vein" />
          {[10, 25, 40].map((y, i) => <use key={y} href={`#flower-${i % 2 ? "gold" : "orange"}`} x={-10} y={y - 8} width="20" height="20" />)}
        </g>
      </svg>
    ))}
  </div>
);

/** Petals that fall once, when the last debt in a group is paid. */
export const Petals = () => (
  <div className="petals" aria-hidden="true">
    {Array.from({ length: 44 }, (_, i) => (
      <i key={i} style={{
        left: `${(i * 61.8) % 100}%`, width: 10 + (i * 7) % 12, animationDelay: `${((i * 37) % 90) / 100}s`,
        animationDuration: `${2.2 + ((i * 13) % 14) / 10}s`, background: ["#ffb71b", "#ff8a00", "#f6c3c9", "#ffd568"][i % 4],
        ["--drift" as string]: `${((i * 29) % 160) - 80}px`, ["--spin" as string]: `${360 + (i * 83) % 540}deg`,
      }} />
    ))}
  </div>
);
