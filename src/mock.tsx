// Dev-only: /?mock=lobby|host|reveal|play|done renders a screen without a backend.
import { Home, Screens, type Actions, type S } from "./screens";

const id = (n: number) => `p${n}`;
const nicks = ["Mark", "Anna", "Josh", "Priya", "Sam", "Ellie"];
const base: S = {
  code: "KQRT", v: 1, round: 1, left: 0, phase: "lobby", hard: true, endsAt: 0, names: [], canUndo: true, winner: null, inCount: 4,
  me: { id: id(0), host: false, submitted: false, retry: false },
  players: nicks.map((nick, i) => ({ id: id(i), nick, empire: id(i), wins: [3, 1, 0, 2, 0, 1][i] })),
  reveal: [],
};
const names = ["Dolly Parton", "Batman", "Taylor Swift", "Winston Churchill", "Shrek", "Serena Williams", "Yoda"];
const a = new Proxy({}, { get: () => () => {} }) as Actions;

export function Mock({ name }: { name: string }) {
  if (name === "home") return <Home code="" onJoin={async () => {}} />;
  if (name === "join") return <Home code="KQRT" onJoin={async () => {}} />;
  const s: S =
    name === "host" ? { ...base, inCount: 6, me: { ...base.me, host: true, submitted: true } }
    : name === "reveal" ? { ...base, phase: "reveal", names, endsAt: Date.now() + 19_000 }
    : name === "play" ? {
        ...base, phase: "play", me: { ...base.me, host: true },
        players: base.players.map((p, i) => ({ ...p, empire: id([0, 0, 2, 2, 2, 5][i]) })),
      }
    : name === "done" ? {
        ...base, phase: "done", winner: id(3), me: { ...base.me, host: true },
        reveal: [...nicks.map((nick, i) => ({ nick, name: names[i] })), { nick: "", name: names[6] }],
      }
    : base;
  return <Screens s={s} a={a} />;
}
