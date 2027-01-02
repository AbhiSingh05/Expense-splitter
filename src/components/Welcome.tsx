import { CAN_SCAN } from "../lib/cloudConfig";
import { useSeen } from "../lib/motion";

const PEOPLE = [["R", "#2f4b9b", 62], ["A", "#ffb71b", 180], ["K", "#2f7d4f", 298]] as const;

/** One bill turning into three equal shares. */
export const SplitScene = () => (
  <svg className="split-scene" viewBox="0 0 360 250" role="img" aria-label="A bill of ₹1,200 split between three friends, ₹400 each">
    <g className="paper">
      <path d="M122 8h116v118l-9.700-7-9.700 7-9.700-7-9.700 7-9.600-7-9.700 7-9.700-7-9.700 7-9.600-7-9.700 7-9.700-7-9.800 7z" fill="#fff" />
      <path d="M138 30h46M138 46h34M138 62h52M206 30h16M206 46h16M206 62h16" stroke="#e3b9be" strokeWidth="5" />
      <path d="M138 78h84" stroke="#a8182b" strokeWidth="2" strokeDasharray="5 4" />
      <text x="180" y="105" textAnchor="middle" fontSize="24" fill="#a8182b">₹1,200</text>
    </g>
    {PEOPLE.map(([letter, colour, x], i) => (
      <g key={letter} transform={`translate(${x} 200)`}>
        <circle r="27" fill={colour} stroke="#fff" strokeWidth="4" />
        <text y="9" textAnchor="middle" fontSize="25" fill={colour === "#ffb71b" ? "#2b0b11" : "#fff"}>{letter}</text>
        <g className="slip-out" style={{ ["--x" as string]: `${180 - x}px`, animationDelay: `${i * 0.16}s` }}>
          <rect x="-34" y="-66" width="68" height="30" rx="7" fill="#ffb71b" /><text y="-44.500" textAnchor="middle" fontSize="19" fill="#2b0b11">₹400</text>
        </g>
      </g>
    ))}
  </svg>
);

const SCENES = {
  Trip: <><rect width="200" height="120" fill="#ffd27a" /><circle cx="146" cy="44" r="21" fill="#ff8200" /><path d="M0 76q50-20 100-4t100-6v54H0z" fill="#2a9d9a" /><path d="M0 92q60-12 120 2t80-4v30H0z" fill="#f3e0b5" />
    <path d="M54 98q6-34-4-58" stroke="#8a5a2b" strokeWidth="6" fill="none" /><path d="M50 40q-26-10-38 8 20-6 38-4-20 6-22 24 12-14 24-22 6 12 22 16-4-16-20-20 18-6 30 4-10-18-34-6z" fill="#2f7d4f" /><path d="M118 100h42l-6 10h-30z" fill="#a8182b" /><path d="M138 100V72l20 24z" fill="#fff" /></>,
  Flat: <><rect width="200" height="120" fill="#31407e" /><circle cx="164" cy="26" r="12" fill="#ffe9a8" /><rect x="52" y="20" width="96" height="100" fill="#e0785c" /><rect x="44" y="14" width="112" height="9" fill="#a8452c" />
    {[32, 58, 84].flatMap((y, r) => [62, 90, 118].map((x, c) => <rect key={`${x}${y}`} x={x} y={y} width="20" height="16" rx="2" fill={(r + c) % 2 ? "#7c3a2a" : "#ffd568"} />))}
    <rect x="90" y="106" width="20" height="14" fill="#5b2417" /><path d="M0 112h52v8H0zM148 112h52v8h-52z" fill="#2f7d4f" /></>,
  Dinner: <><rect width="200" height="120" fill="#8a1022" /><circle cx="100" cy="62" r="49" fill="#d9dde3" /><circle cx="100" cy="62" r="42" fill="#eef1f4" /><circle cx="82" cy="45" r="13" fill="#c9ced6" /><circle cx="82" cy="45" r="10" fill="#ff8200" />
    <circle cx="114" cy="41" r="13" fill="#c9ced6" /><circle cx="114" cy="41" r="10" fill="#2f7d4f" /><circle cx="128" cy="68" r="12" fill="#c9ced6" /><circle cx="128" cy="68" r="9" fill="#ffd568" /><path d="M64 72a20 20 0 0 1 38-6q6 20-12 26-20 2-26-20z" fill="#f0c98a" /><path d="M72 74h.01M84 82h.01M90 70h.01" stroke="#a86a2b" strokeWidth="5" /><path d="M176 28v64M170 28v16q0 6 6 6t6-6V28M24 28q-9 12 0 24v40" stroke="#d9dde3" strokeWidth="5" fill="none" /></>,
  Party: <><rect width="200" height="120" fill="#5b3a9a" /><path d="M0 14q50 26 100 8t100-8" stroke="#fff" strokeWidth="2" fill="none" />{[20, 52, 84, 118, 150, 180].map((x, i) => <path key={x} d={`M${x - 8} ${[22, 29, 28, 20, 17, 15][i]}h16l-8 15z`} fill={["#ffb71b", "#ff7a8a", "#4cc27e"][i % 3]} />)}
    <path d="M58 92V76q0-8 8-8h68q8 0 8 8v16z" fill="#ff9fb0" /><path d="M58 78q10 12 21 0t21 0 21 0 21 0v-4q0-6-8-6H66q-8 0-8 6z" fill="#fff" /><rect x="44" y="92" width="112" height="8" rx="4" fill="#d9dde3" /><path d="M80 68V52M100 68V48M120 68V52" stroke="#ffd568" strokeWidth="5" /><path d="M80 48q-5-6 0-11 5 5 0 11zM100 44q-5-6 0-11 5 5 0 11zM120 48q-5-6 0-11 5 5 0 11z" fill="#ff8200" /></>,
} as const;
const KINDS = [["Trip", "Goa, Manali, a weekend"], ["Flat", "Rent, WiFi, groceries"], ["Dinner", "One bill, many plates"], ["Party", "Cake, food, decoration"]] as const;

const STEPS = [
  ["Add your people", "Type their names, or send a link so they can join from their own phone.", "M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M18 8v6M15 11h6"],
  ["Add what was spent", CAN_SCAN ? "Type it in, or take a photo of the bill and let the items fill in." : "Split it equally, by amount, or by what each person had.", "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"],
  ["Settle up", "See who pays whom in the fewest steps, and pay by UPI with a QR code.", "M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"],
] as const;

interface Props { onStart: (name: string) => void; onSample: (() => void) | null; onSignIn: (() => void) | null }

/** What a new person sees below the header, before there is any group. */
export function Welcome({ onStart, onSample, onSignIn }: Props) {
  const steps = useSeen<HTMLElement>();
  return (
    <main className="welcome">
      <section>
        <h2>What are you splitting?</h2>
        <ul className="kinds">
          {KINDS.map(([name, hint], i) => (
            <li key={name} style={{ animationDelay: `${i * 80}ms` }}>
              <button onClick={() => onStart(name)}><svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{SCENES[name]}</svg><span><b>{name}</b><small>{hint}</small></span></button>
            </li>
          ))}
        </ul>
      </section>
      <section className="how" ref={steps}>
        <h2>How it works</h2>
        <ol>
          {STEPS.map(([title, text, icon]) => <li key={title}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg><div><h3>{title}</h3><p>{text}</p></div></li>)}
        </ol>
      </section>
      {(onSample || onSignIn) && (
        <section className="more-ways">
          {onSignIn && <div><p><b>Already use Hisaab?</b> Sign in and your groups open here.</p><button onClick={onSignIn}>Sign in</button></div>}
          {onSample && <div><p><b>Just looking?</b> Open a made-up trip and try everything.</p><button onClick={onSample}>Show a sample</button></div>}
        </section>
      )}
    </main>
  );
}
