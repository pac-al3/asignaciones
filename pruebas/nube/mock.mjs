// Imitación de Supabase para las pruebas (auth anónima + lo justo de PostgREST) sobre un PostgreSQL local con nube/esquema.sql.
// La arranca pruebas/nube/preparar.sh. Puerto 8125.
import http from "http"; import pg from "pg"; import crypto from "crypto";
const pool = new pg.Pool({ host: "/tmp/atril-pg", port: 5499, user: "postgres", database: "postgres" });
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (sub) => `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u({ sub, role: "authenticated", is_anonymous: true, exp: Math.floor(Date.now() / 1000) + 3600, aud: "authenticated" })}.firma`;
const subDe = (req) => { try { return JSON.parse(Buffer.from((req.headers.authorization || "").split(" ")[1].split(".")[1], "base64url")).sub; } catch { return null; } };
const COLS = /^[a-z_,]+$/;
async function comoUsuario(sub, fn) {
  const c = await pool.connect();
  try { await c.query("begin"); await c.query("set local role authenticated"); await c.query("select set_config('request.jwt.claim.sub', $1, true)", [sub || ""]);
    const r = await fn(c); await c.query("commit"); return r; }
  catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
}
function filtros(params) {
  const w = [], v = [];
  for (const [k, val] of params) {
    if (["select", "order", "limit"].includes(k)) continue;
    const m = /^(eq|gt|lt|gte|lte)\.(.*)$/.exec(val); if (!m) continue;
    const op = { eq: "=", gt: ">", lt: "<", gte: ">=", lte: "<=" }[m[1]];
    v.push(m[2]); w.push(`${k} ${op} $${v.length}`);
  }
  return { where: w.length ? " where " + w.join(" and ") : "", v };
}
http.createServer(async (req, res) => {
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  let body = ""; for await (const ch of req) body += ch;
  const u = new URL(req.url, "http://x"); const send = (st, o) => { res.writeHead(st, { ...cors, "content-type": "application/json" }); res.end(o === undefined ? "" : JSON.stringify(o)); };
  try {
    if (u.pathname === "/auth/v1/signup") {
      const id = crypto.randomUUID();
      return send(200, { access_token: jwt(id), refresh_token: "r" + id, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: { id, aud: "authenticated", role: "authenticated", is_anonymous: true } });
    }
    if (u.pathname.startsWith("/auth/v1/user")) { const s = subDe(req); return send(200, { id: s, aud: "authenticated", role: "authenticated", is_anonymous: true }); }
    const sub = subDe(req);
    let m = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(u.pathname);
    if (m) {
      const args = JSON.parse(body || "{}"); const ks = Object.keys(args);
      const r = await comoUsuario(sub, (c) => c.query(`select public.${m[1]}(${ks.map((k, i) => `${k} => $${i + 1}`).join(",")}) as r`, ks.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k]))));
      return send(200, r.rows[0].r);
    }
    m = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
    if (m) {
      const t = m[1]; const { where, v } = filtros(u.searchParams);
      const sel = u.searchParams.get("select") || "*"; if (sel !== "*" && !COLS.test(sel)) throw new Error("select raro");
      const uno = (req.headers.accept || "").includes("vnd.pgrst.object");
      if (req.method === "GET") {
        const ord = u.searchParams.get("order"); const o = ord ? ` order by ${ord.split(".")[0]}` : "";
        const r = await comoUsuario(sub, (c) => c.query(`select ${sel} from public.${t}${where}${o}`, v));
        for (const row of r.rows) for (const k in row) if (row[k] instanceof Date) row[k] = row[k].toISOString();
        if (uno) return r.rows.length === 1 ? send(200, r.rows[0]) : send(406, { message: "no rows" });
        return send(200, r.rows);
      }
      if (req.method === "PATCH") {
        const d = JSON.parse(body); const ks = Object.keys(d);
        await comoUsuario(sub, (c) => c.query(`update public.${t} set ${ks.map((k, i) => `${k} = $${v.length + i + 1}`).join(",")}${where}`, [...v, ...ks.map((k) => d[k])]));
        return send(204);
      }
      if (req.method === "DELETE") { await comoUsuario(sub, (c) => c.query(`delete from public.${t}${where}`, v)); return send(204); }
    }
    send(404, { message: "no" });
  } catch (e) { send(400, { message: e.message, code: e.code }); }
}).listen(8125, () => console.log("mock en 8125"));
