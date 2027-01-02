import { AUTHOR } from "../lib/author";
import { useSeen } from "../lib/motion";

/** Rings of a rangoli, from the outside in: petals, length, width, distance from the centre, colour. */
const RINGS = [
  { n: 20, far: 196, near: 150, w: 21, fill: "#f6c3c9" },
  { n: 20, far: 158, near: 108, w: 14, fill: "#ffb71b" },
  { n: 14, far: 116, near: 66, w: 16, fill: "#ff8200" },
  { n: 10, far: 76, near: 34, w: 13, fill: "#fff" },
  { n: 8, far: 44, near: 6, w: 10, fill: "#ffb71b" },
];
const petal = (far: number, near: number, w: number) => {
  const mid = (far * 0.55 + near * 0.45);
  return `M0 ${-near}C${-w} ${-mid} ${-w * 0.8} ${-far * 0.94} 0 ${-far}C${w * 0.8} ${-far * 0.94} ${w} ${-mid} 0 ${-near}Z`;
};

const Rangoli = () => (
  <svg className="rangoli" viewBox="-200 -200 400 200" aria-hidden="true">
    {RINGS.map((r, i) => (
      <g key={r.far} style={{ transitionDelay: `${(RINGS.length - i) * 110}ms` }}>
        <g className={i % 2 ? "turn back" : "turn"}>
          {Array.from({ length: r.n }, (_, k) => <path key={k} d={petal(r.far, r.near, r.w)} fill={r.fill} transform={`rotate(${(360 / r.n) * k})`} />)}
          {i < 3 && Array.from({ length: r.n }, (_, k) => <circle key={k} cy={-r.far + 6} r={i ? 3.4 : 4} fill="#fff" transform={`rotate(${(360 / r.n) * (k + 0.5)})`} />)}
        </g>
      </g>
    ))}
  </svg>
);

interface Props { synced: boolean; sample: boolean; status: string; onBackup: () => void; onAbout: () => void; onInstall: (() => void) | null }

export function Footer({ synced, sample, status, onBackup, onAbout, onInstall }: Props) {
  const box = useSeen<HTMLElement>(true);
  return (
    <footer className="foot" ref={box}>
      <div>
        <h2>{synced ? "One account book, on every phone" : "Your account book stays with you"}</h2>
        <p>{synced ? "This group is saved in your account. Only the people who joined it can open it." : "Everything is saved in this browser only, and nothing is sent to a server."} {status}</p>
        {sample && <p>This group is sample data: edit it or delete it.</p>}
        <div className="actions">
          <button className="save-copy" onClick={onBackup}>Back up or restore</button>
          {onInstall && <button className="line" onClick={onInstall}>Install as an app</button>}
        </div>
        <p className="by">Designed and built by <button onClick={onAbout}>{AUTHOR.name}</button></p>
      </div>
      <Rangoli />
    </footer>
  );
}
