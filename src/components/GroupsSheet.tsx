import { isDemo } from "../lib/backup";
import { balancesOf } from "../lib/ledger";
import { formatMoney } from "../lib/money";
import type { Group } from "../lib/types";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";

interface Props { groups: Group[]; active: string | undefined; onPick: (id: string) => void; onNew: () => void; onBackup: () => void; onClose: () => void }

export function GroupsSheet({ groups, active, onPick, onNew, onBackup, onClose }: Props) {
  return (
    <Dialog title="Your groups" onClose={onClose} onSubmit={onNew} footer={<>
      <button type="button" className="quiet" onClick={onBackup}>Backup</button>
      <button className="main">New group</button>
    </>}>
      <ul className="groups">
        {groups.map((g) => {
          const net = balancesOf(g)[g.me] ?? 0;
          return (
            <li key={g.id}>
              <button type="button" aria-current={g.id === active || undefined} onClick={() => onPick(g.id)}>
                <span><b>{g.name}</b><small>{isDemo(g) && <mark>Sample</mark>}{net ? `${formatMoney(Math.abs(net))} ${net > 0 ? "to get back" : "to pay"}` : "Settled up"}</small></span>
                <span className="stack" aria-hidden="true">{g.members.slice(0, 4).map((m) => <Avatar key={m.id} members={g.members} id={m.id} />)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
