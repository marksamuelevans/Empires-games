import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { View } from "../server/game";

export type S = View & { endsAt: number };
export type Actions = {
  submit: (name: string) => unknown;
  setHard: (hard: boolean) => unknown;
  kick: (id: string) => unknown;
  start: () => unknown;
  caught: (by: string) => unknown;
  undo: () => unknown;
  again: () => unknown;
  leave: () => unknown;
};

const REVEAL_MS = 30_000;
const STROKE = 10;
const RADIUS = 34;

/** The green outline. `progress` 0→1 drains it, which is the reveal timer. */
export function Frame({ progress = 0, children }: { progress?: number; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const w = box.w - STROKE;
  const h = box.h - STROKE;
  const len = 2 * (w + h) - 8 * RADIUS + 2 * Math.PI * RADIUS;
  return (
    <div className="frame" ref={ref}>
      {box.w > 0 && progress < 1 && (
        <svg className="edge" width={box.w} height={box.h} aria-hidden>
          <rect
            x={STROKE / 2} y={STROKE / 2} width={w} height={h} rx={RADIUS}
            fill="none" stroke="currentColor" strokeWidth={STROKE} strokeLinecap="round"
            strokeDasharray={len} strokeDashoffset={len * progress}
          />
        </svg>
      )}
      <div className="in">{children}</div>
    </div>
  );
}

export function Go({ onClick, disabled }: { onClick?: () => void; disabled?: boolean }) {
  return (
    <button className="go" onClick={onClick} disabled={disabled} aria-label="Go">
      <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 17 17 7M9 7h8v8" />
      </svg>
    </button>
  );
}

export function Home({ code, onJoin }: { code: string; onJoin: (nick: string, code: string) => Promise<void> }) {
  const [nick, setNick] = useState(() => localStorage.getItem("empires.nick") ?? "");
  const [joining, setJoining] = useState(!!code);
  const [c, setC] = useState(code);
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const named = !!nick.trim();
  const go = async (roomCode: string) => {
    if (busy || !named) return;
    setBusy(true);
    try {
      await onJoin(nick, roomCode);
    } catch {
      setBad(true);
      setTimeout(() => setBad(false), 500);
    }
    setBusy(false);
  };
  const name = (
    <input value={nick} onChange={(e) => setNick(e.target.value)} placeholder="your name" maxLength={14} autoComplete="off" autoCapitalize="words" enterKeyHint="done" />
  );

  if (!joining)
    return (
      <Frame>
        <h1>Empires</h1>
        <form className="fields" onSubmit={(e) => e.preventDefault()}>{name}</form>
        <div className="choices">
          <button className="big on" disabled={!named || busy} onClick={() => go("")}>Host a game</button>
          <button className="big" disabled={!named || busy} onClick={() => setJoining(true)}>Join a game</button>
        </div>
      </Frame>
    );

  return (
    <Frame>
      <h1>Join</h1>
      <form className="fields" onSubmit={(e) => (e.preventDefault(), c.length === 4 && go(c))}>
        {name}
        <input
          className={bad ? "code bad" : "code"} value={c} autoFocus={named}
          onChange={(e) => setC(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))}
          placeholder="game code" maxLength={4} autoComplete="off" autoCapitalize="characters" enterKeyHint="go"
        />
        <button hidden />
      </form>
      <div className="bar">
        <Go onClick={() => go(c)} disabled={!named || c.length !== 4 || busy} />
        <button className="pill dim" onClick={() => setJoining(false)}>Back</button>
      </div>
    </Frame>
  );
}

export function Screens({ s, a }: { s: S; a: Actions }) {
  if (s.phase === "lobby") return <Lobby s={s} a={a} />;
  if (s.phase === "reveal") return <Reveal s={s} />;
  if (s.phase === "play") return <Play s={s} a={a} />;
  return <Done s={s} a={a} />;
}

function Lobby({ s, a }: { s: S; a: Actions }) {
  const [name, setName] = useState("");
  const link = `${location.origin}${location.pathname}?r=${s.code}`;
  const share = () => (navigator.share ? navigator.share({ url: link }).catch(() => {}) : navigator.clipboard?.writeText(link));
  const send = () => {
    if (!name.trim()) return;
    a.submit(name);
    setName("");
  };
  const ready = s.players.length > 1 && s.inCount === s.players.length;
  return (
    <Frame>
      <div className="top">
        <button className="back" onClick={a.leave} aria-label="Back">
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </button>
        <button className="code-big" onClick={share}>{s.code}</button>
      </div>

      {s.me.submitted ? (
        <h1 className="g">In</h1>
      ) : (
        <form className="fields" onSubmit={(e) => (e.preventDefault(), send())}>
          <input
            key={String(s.me.retry)} className={s.me.retry ? "bad" : ""} value={name}
            onChange={(e) => setName(e.target.value)} placeholder={s.me.retry ? "again" : "secret name"}
            maxLength={32} autoComplete="off" autoCorrect="off" autoCapitalize="words" enterKeyHint="send"
          />
          <button hidden />
        </form>
      )}

      <ul className="roster">
        {s.players.map((p) => (
          <li key={p.id} className={p.id === s.me.id ? "w" : ""}>
            {p.nick}
            {s.me.host && p.id !== s.me.id && (
              <button className="x" onClick={() => a.kick(p.id)} aria-label="Remove">×</button>
            )}
          </li>
        ))}
      </ul>

      <div className="bar">
        {!s.me.submitted ? <Go onClick={send} disabled={!name.trim()} /> : s.me.host ? <Go onClick={a.start} disabled={!ready} /> : <span />}
        <div className="side">
          {s.me.host && (
            <button className={s.hard ? "pill on" : "pill"} onClick={() => a.setHard(!s.hard)} aria-pressed={s.hard}>Hard</button>
          )}
          <span className="count">{s.inCount}/{s.players.length}</span>
        </div>
      </div>
    </Frame>
  );
}

function Reveal({ s }: { s: S }) {
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const left = Math.min(REVEAL_MS, s.endsAt - Date.now());
      setP(Math.min(1, Math.max(0, 1 - left / REVEAL_MS)));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [s.endsAt]);
  const n = Math.max(1, s.names.length);
  const longest = Math.max(6, ...s.names.map((x) => x.length));
  const size = `min(60px, calc((100dvh - 120px) / ${n * 1.18}), calc((100vw - 100px) / ${longest * 0.6}))`;
  return (
    <Frame progress={p}>
      {p < 1 && (
        <ul className="names" style={{ fontSize: size }}>
          {s.names.map((x, i) => <li key={i}>{x}</li>)}
        </ul>
      )}
    </Frame>
  );
}

function Play({ s, a }: { s: S; a: Actions }) {
  const [picking, setPicking] = useState(false);
  const leaders = s.players.filter((p) => p.empire === p.id);
  const free = leaders.some((p) => p.id === s.me.id);
  return (
    <Frame>
      <ul className="empires">
        {leaders.map((l) => {
          const mine = l.id === s.me.id;
          const members = s.players.filter((p) => p.empire === l.id && p.id !== l.id);
          const pick = picking && !mine;
          return (
            <li key={l.id}>
              <button
                className={pick ? "leader pick" : mine ? "leader g" : "leader"} disabled={!pick}
                onClick={() => (a.caught(l.id), setPicking(false))}
              >
                {l.nick}
              </button>
              {members.length > 0 && <p>{members.map((m) => m.nick).join(" · ")}</p>}
            </li>
          );
        })}
      </ul>
      <div className="bar">
        {free ? (
          <button className={picking ? "pill on" : "pill"} onClick={() => setPicking(!picking)}>Caught</button>
        ) : <span />}
        {s.me.host && s.canUndo && <button className="pill dim" onClick={a.undo}>Undo</button>}
      </div>
    </Frame>
  );
}

function Done({ s, a }: { s: S; a: Actions }) {
  const winner = s.players.find((p) => p.id === s.winner);
  const tally = [...s.players].sort((x, y) => y.wins - x.wins);
  return (
    <Frame>
      <h1 className="g">{winner?.nick}</h1>
      <ul className="tally">
        {tally.map((p) => (
          <li key={p.id} className={p.id === s.winner ? "w" : ""}>
            {p.nick} <b>{p.wins}</b>
          </li>
        ))}
      </ul>
      <ul className="whos">
        {s.reveal.map((r, i) => (
          <li key={i}>
            {r.name} <i>{r.nick || "✕"}</i>
          </li>
        ))}
      </ul>
      <div className="bar">
        {s.me.host ? <Go onClick={a.again} /> : <span />}
        {s.me.host && s.canUndo && <button className="pill dim" onClick={a.undo}>Undo</button>}
      </div>
    </Frame>
  );
}
