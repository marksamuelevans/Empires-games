import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { act, cleanNick, join, newCode, newRoom, Nope, settle, view, type Room } from "../../server/game";

const db = getDatabase();

type Row = { data: Room | string; version: number };
const parse = (d: Room | string): Room => (typeof d === "string" ? JSON.parse(d) : d);

async function read(code: string) {
  const rows = await db.sql<Row>`SELECT data, version FROM rooms WHERE code = ${code}`;
  return rows[0] ? { room: parse(rows[0].data), version: Number(rows[0].version) } : null;
}

/** Read, change, write back only if nobody else wrote in between. Retries on a clash. */
async function mutate(code: string, change: (room: Room) => void) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const row = await read(code);
    if (!row) return null;
    settle(row.room, Date.now());
    change(row.room);
    const saved = await db.sql<{ version: number }>`
      UPDATE rooms SET data = ${JSON.stringify(row.room)}::jsonb, version = version + 1, updated_at = now()
      WHERE code = ${code} AND version = ${row.version}
      RETURNING version`;
    if (saved.length) return { room: row.room, version: Number(saved[0].version) };
  }
  throw new Error("busy");
}

export default async (req: Request) => {
  if (req.method === "GET") {
    await db.sql`SELECT 1 FROM rooms LIMIT 1`;
    return Response.json({ ok: true });
  }
  if (req.method !== "POST") return new Response(null, { status: 405 });

  let a: Record<string, unknown>;
  try {
    a = await req.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const op = String(a.op ?? "");
  const token = String(a.token ?? "");
  const code = String(a.code ?? "").trim().toUpperCase().slice(0, 4);
  if (token.length < 16 || token.length > 64) return new Response(null, { status: 400 });

  try {
    if (op === "join") {
      const nick = cleanNick(a.nick);
      if (!nick) throw new Nope();
      if (!code) {
        await db.sql`DELETE FROM rooms WHERE updated_at < now() - interval '180 days'`;
        for (let i = 0; i < 20; i++) {
          const fresh = newCode();
          const made = await db.sql<{ code: string }>`
            INSERT INTO rooms (code, data) VALUES (${fresh}, ${JSON.stringify(newRoom(fresh, token, nick))}::jsonb)
            ON CONFLICT (code) DO NOTHING RETURNING code`;
          if (made.length) return Response.json({ code: fresh });
        }
        throw new Error("busy");
      }
      const done = await mutate(code, (room) => join(room, token, nick));
      if (!done) throw new Nope();
      return Response.json({ code });
    }

    if (op === "state") {
      const row = await read(code);
      return Response.json(row ? view(row.room, token, Date.now(), row.version) : null);
    }

    const done = await mutate(code, (room) => act(room, token, op, a, Date.now()));
    return Response.json(done ? view(done.room, token, Date.now(), done.version) : null);
  } catch (e) {
    if (e instanceof Nope) return new Response(null, { status: 400 });
    console.error(e);
    return new Response(null, { status: 500 });
  }
};

export const config: Config = { path: "/api" };
