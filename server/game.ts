// Game rules as plain functions over one room object. No I/O here.

export const REVEAL_MS = 30_000;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

const DECOYS = [
  "Abraham Lincoln", "Albert Einstein", "Cleopatra", "Elvis Presley", "Marilyn Monroe",
  "Sherlock Holmes", "Harry Potter", "Darth Vader", "Batman", "Mickey Mouse",
  "Taylor Swift", "Beyoncé", "Michael Jordan", "Serena Williams", "Tom Hanks",
  "Oprah Winfrey", "Dolly Parton", "Shakespeare", "Mozart", "Picasso",
  "Santa Claus", "James Bond", "Indiana Jones", "Spider-Man", "Wonder Woman",
  "Winnie the Pooh", "Shrek", "Yoda", "Gandalf", "Frodo",
  "Homer Simpson", "SpongeBob", "Mario", "Pikachu", "Elsa",
  "Napoleon", "Julius Caesar", "Queen Victoria", "Winston Churchill", "George Washington",
  "Muhammad Ali", "Tiger Woods", "Lionel Messi", "Usain Bolt", "Simone Biles",
  "Lady Gaga", "Elton John", "Johnny Cash", "Bob Marley", "Freddie Mercury",
  "Mr. Bean", "Willy Wonka", "Mary Poppins", "Peter Pan", "Robin Hood",
  "Dracula", "Frankenstein", "Tarzan", "Zorro", "King Kong",
  "Marie Curie", "Isaac Newton", "Leonardo da Vinci", "Vincent van Gogh", "Frida Kahlo",
  "Joan of Arc", "Genghis Khan", "Alexander the Great", "King Arthur", "Henry VIII",
  "Martin Luther King Jr.", "Rosa Parks", "Nelson Mandela", "Gandhi", "Mother Teresa",
  "Neil Armstrong", "Amelia Earhart", "Walt Disney", "Charlie Chaplin", "Audrey Hepburn",
  "Babe Ruth", "Tom Brady", "LeBron James", "Cristiano Ronaldo", "Wayne Gretzky",
  "Michael Jackson", "Madonna", "Frank Sinatra", "Adele", "Ed Sheeran",
  "Dwayne Johnson", "Morgan Freeman", "Julia Roberts", "Jackie Chan", "Keanu Reeves",
  "Superman", "Iron Man", "Captain America", "Hulk", "Thor",
  "Luke Skywalker", "Princess Leia", "Hermione Granger", "Dumbledore", "Katniss Everdeen",
  "Buzz Lightyear", "Woody", "Simba", "Cinderella", "Snow White",
  "Scooby-Doo", "Bugs Bunny", "Charlie Brown", "Kermit the Frog", "Donald Duck",
  "Sonic", "Luigi", "Jack Sparrow", "Forrest Gump", "Rocky Balboa",
];

export type Player = {
  id: string;
  token: string;
  nick: string;
  name?: string;
  retry: boolean;
  empire?: string;
  wins: number;
};

export type Room = {
  code: string;
  host: string;
  phase: "lobby" | "reveal" | "play" | "done";
  hard: boolean;
  round: number;
  names: string[]; // shuffled list shown during the reveal, wiped after
  endsAt: number;
  decoy?: string;
  banned: string[]; // normalised names two players both chose this round
  history: { from: string; to: string; moved: string[] }[];
  winner?: string;
  players: Player[];
};

export type View = {
  code: string;
  v: number;
  phase: Room["phase"];
  hard: boolean;
  round: number;
  left: number; // ms of reveal remaining
  names: string[];
  canUndo: boolean;
  winner: string | null;
  inCount: number;
  me: { id: string; host: boolean; submitted: boolean; retry: boolean };
  players: { id: string; nick: string; empire: string | null; wins: number }[];
  reveal: { nick: string; name: string }[];
};

export class Nope extends Error {}
const no = (): never => {
  throw new Nope("no");
};

const norm = (s: string) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

const newId = () => Math.random().toString(36).slice(2, 10);

export const newCode = () =>
  Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");

export const cleanNick = (nick: unknown) => String(nick ?? "").trim().slice(0, 14);

export function newRoom(code: string, token: string, nick: string): Room {
  const host: Player = { id: newId(), token, nick, retry: false, wins: 0 };
  return {
    code, host: host.id, phase: "lobby", hard: false, round: 0,
    names: [], endsAt: 0, banned: [], history: [], players: [host],
  };
}

/** The reveal ends by the clock: once time is up the names are gone for good. */
export function settle(room: Room, now: number) {
  if (room.phase === "reveal" && now >= room.endsAt) {
    room.phase = "play";
    room.names = [];
  }
}

export function join(room: Room, token: string, nick: string) {
  const mine = room.players.find((p) => p.token === token);
  if (mine) mine.nick = nick;
  else if (room.phase === "lobby" && room.players.length < 30)
    room.players.push({ id: newId(), token, nick, retry: false, wins: 0 });
  else no();
  // A room everyone left gets a new host when someone comes back.
  if (!room.players.some((p) => p.id === room.host)) room.host = room.players[0].id;
}

export function act(room: Room, token: string, op: string, a: Record<string, unknown>, now: number) {
  const me = room.players.find((p) => p.token === token) ?? no();
  const host = room.host === me.id;
  const leaders = () => room.players.filter((p) => p.empire === p.id);

  switch (op) {
    case "submit": {
      const name = String(a.name ?? "").trim().replace(/\s+/g, " ").slice(0, 32);
      const n = norm(name);
      if (room.phase !== "lobby" || !n) return;
      if (room.banned.includes(n)) {
        me.name = undefined;
        me.retry = true;
        return;
      }
      const clash = room.players.find((p) => p !== me && p.name && norm(p.name) === n);
      if (clash) {
        clash.name = me.name = undefined;
        clash.retry = me.retry = true;
        room.banned.push(n);
        return;
      }
      me.name = name;
      me.retry = false;
      return;
    }

    case "leave":
      if (room.phase !== "lobby") return;
      room.players = room.players.filter((p) => p !== me);
      if (host) room.host = room.players[0]?.id ?? "";
      return;

    case "setHard":
      if (host && room.phase === "lobby") room.hard = !!a.hard;
      return;

    case "kick":
      if (host && room.phase === "lobby" && a.id !== me.id)
        room.players = room.players.filter((p) => p.id !== a.id);
      return;

    case "start": {
      if (!host || room.phase !== "lobby" || room.players.length < 2) return;
      if (room.players.some((p) => !p.name)) return;
      const names = room.players.map((p) => p.name!);
      room.decoy = undefined;
      if (room.hard) {
        const taken = new Set([...names.map(norm), ...room.banned]);
        const pool = DECOYS.filter((d) => !taken.has(norm(d)));
        room.decoy = pool[Math.floor(Math.random() * pool.length)];
        if (room.decoy) names.push(room.decoy);
      }
      for (let i = names.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [names[i], names[j]] = [names[j], names[i]];
      }
      for (const p of room.players) {
        p.empire = p.id;
        p.retry = false;
      }
      Object.assign(room, {
        phase: "reveal", names, round: room.round + 1, history: [], winner: undefined,
        endsAt: now + REVEAL_MS,
      });
      return;
    }

    case "caught": {
      const by = room.players.find((p) => p.id === a.by);
      if (room.phase !== "play" || !by || by === me) return;
      if (me.empire !== me.id || by.empire !== by.id) return;
      const moved = room.players.filter((p) => p.empire === me.id);
      for (const p of moved) p.empire = by.id;
      room.history.push({ from: me.id, to: by.id, moved: moved.map((p) => p.id) });
      if (leaders().length === 1) {
        by.wins += 1;
        room.phase = "done";
        room.winner = by.id;
      }
      return;
    }

    case "undo": {
      if (!host || (room.phase !== "play" && room.phase !== "done")) return;
      const last = room.history.pop();
      if (!last) return;
      for (const p of room.players) if (last.moved.includes(p.id)) p.empire = last.from;
      if (room.phase === "done") {
        const w = room.players.find((p) => p.id === room.winner);
        if (w) w.wins = Math.max(0, w.wins - 1);
      }
      room.phase = "play";
      room.winner = undefined;
      return;
    }

    case "again": {
      if (!host || room.phase !== "done") return;
      for (const p of room.players) {
        p.name = p.empire = undefined;
        p.retry = false;
      }
      Object.assign(room, {
        phase: "lobby", names: [], banned: [], history: [], decoy: undefined, winner: undefined,
      });
      return;
    }

    default:
      no();
  }
}

/** What one player is allowed to see. Never links a name to its owner before the round ends. */
export function view(room: Room, token: string, now: number, v: number): View | null {
  const me = room.players.find((p) => p.token === token);
  if (!me) return null;
  const revealing = room.phase === "reveal" && now < room.endsAt;
  const phase = room.phase === "reveal" && !revealing ? "play" : room.phase;
  return {
    code: room.code,
    v,
    phase,
    hard: room.hard,
    round: room.round,
    left: revealing ? room.endsAt - now : 0,
    names: revealing ? room.names : [],
    canUndo: room.history.length > 0,
    winner: room.winner ?? null,
    inCount: room.players.filter((p) => p.name).length,
    me: { id: me.id, host: room.host === me.id, submitted: !!me.name, retry: me.retry },
    players: room.players.map((p) => ({ id: p.id, nick: p.nick, empire: p.empire ?? null, wins: p.wins })),
    reveal:
      phase === "done"
        ? [
            ...room.players.map((p) => ({ nick: p.nick, name: p.name ?? "" })),
            ...(room.decoy ? [{ nick: "", name: room.decoy }] : []),
          ]
        : [],
  };
}
