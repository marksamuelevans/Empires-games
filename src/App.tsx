import { useCallback, useEffect, useRef, useState } from "react";
import type { View } from "../server/game";
import { Frame, Go, Home, Screens, type Actions, type S } from "./screens";

function getToken() {
  let t = localStorage.getItem("empires.token");
  if (!t) {
    t = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem("empires.token", t);
  }
  return t;
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const r = await fetch("/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export default function App() {
  const [token] = useState(getToken);
  const [code, setCode] = useState(() => (new URLSearchParams(location.search).get("r") ?? "").toUpperCase());
  const [s, setS] = useState<S | null | undefined>(code ? undefined : null);
  const ends = useRef({ round: -1, at: 0 });

  // Newer writes win; a slow poll can't roll the screen back.
  const take = useCallback((v: View | null) => {
    if (v && v.phase === "reveal") {
      const at = Date.now() + v.left;
      if (ends.current.round !== v.round || at < ends.current.at) ends.current = { round: v.round, at };
    }
    setS((old) => (!v ? null : old && old.code === v.code && old.v > v.v ? old : { ...v, endsAt: ends.current.at }));
  }, []);

  useEffect(() => {
    if (!code) return;
    let off = false;
    const tick = () => {
      if (document.hidden) return;
      call<View | null>({ op: "state", code, token }).then((v) => !off && take(v)).catch(() => {});
    };
    tick();
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      off = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [code, token, take]);

  if (code && s === undefined)
    return (
      <Frame>
        <Go disabled />
      </Frame>
    );

  if (!s)
    return (
      <Home
        code={code}
        onJoin={async (nick, c) => {
          const joined = await call<{ code: string }>({ op: "join", token, nick, code: c });
          localStorage.setItem("empires.nick", nick);
          history.replaceState(null, "", `?r=${joined.code}`);
          setS(undefined);
          setCode(joined.code);
        }}
      />
    );

  const send = (op: string, extra: Record<string, unknown> = {}) =>
    call<View | null>({ op, code: s.code, token, ...extra }).then(take).catch(() => {});
  const a: Actions = {
    submit: (name) => send("submit", { name }),
    setHard: (hard) => send("setHard", { hard }),
    kick: (id) => send("kick", { id }),
    start: () => send("start"),
    caught: (by) => send("caught", { by }),
    undo: () => send("undo"),
    again: () => send("again"),
    leave: async () => {
      await send("leave");
      history.replaceState(null, "", location.pathname);
      setCode("");
      setS(null);
    },
  };
  return <Screens s={s} a={a} />;
}
