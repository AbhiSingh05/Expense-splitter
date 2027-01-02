import { AUTHOR } from "../lib/author";
import { Dialog } from "./Dialog";
import { Marigold } from "./Logo";

const FACTS = [
  ["Exact to the paisa", "Money is kept in whole paise, so shares always add up to the bill."],
  ["Few payments", "A group of n people settles in at most n − 1 payments."],
  ["Works offline", "It installs like an app and keeps your data in your own browser."],
] as const;

export function AboutDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="About Hisaab" onClose={onClose} onSubmit={onClose} footer={<>
      <a className="main" href={AUTHOR.source} target="_blank" rel="noreferrer">See the code</a>
      <a className="quiet" href={AUTHOR.github} target="_blank" rel="noreferrer">GitHub</a>
      {AUTHOR.linkedin && <a className="quiet" href={AUTHOR.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>}
    </>}>
      <div className="maker">
        <Marigold><text y="11" textAnchor="middle">{AUTHOR.name[0]}</text></Marigold>
        <p>Designed and built by<b>{AUTHOR.name}</b>{AUTHOR.line && <span>{AUTHOR.line}</span>}</p>
      </div>
      <p>Hisaab splits shared expenses for trips, flats and dinners, then shows who should pay whom.</p>
      <dl className="facts">
        {FACTS.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}
      </dl>
      <p className="hint">Made with React, TypeScript and Vite.</p>
    </Dialog>
  );
}
