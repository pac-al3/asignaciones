// @ts-check
// Imitación de Supabase para las pruebas (auth anónima + lo justo de PostgREST) sobre un PostgreSQL local con nube/esquema.sql.
// La arranca pruebas/nube/preparar.sh. Puerto 8125.
import http from "http"; import pg from "pg"; import crypto from "crypto";
const pool = new pg.Pool({ host: "/tmp/atril-pg", port: 5499, user: "postgres", database: "postgres" });
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (sub, anonimo = true) => `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u({ sub, role: "authenticated", is_anonymous: anonimo, exp: Math.floor(Date.now() / 1000) + 3600, aud: "authenticated" })}.firma`;
// cuentas con correo y contraseña (como Supabase con «Confirm email» desactivado)
const cuentas = new Map();   // correo -> {id, clave}
// 1.0.196: los correos que empiezan por «conf-» hay que confirmarlos. El código es siempre 123456 y vale una vez por envío.
const mandados = new Map();  // correo -> tipo del último código mandado
const OTP = "123456", hayQueConfirmar = (correo) => correo.startsWith("conf-");
const porId = new Map();     // id -> correo
const usuario = (id) => ({ id, aud: "authenticated", role: "authenticated", email: porId.get(id) || "", is_anonymous: !porId.has(id) });
const sesionDe = (id) => ({ access_token: jwt(id, !porId.has(id)), refresh_token: "r" + id, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: usuario(id) });
const subDe = (req) => { try { return JSON.parse(Buffer.from((req.headers.authorization || "").split(" ")[1].split(".")[1], "base64url").toString("utf8")).sub; } catch { return null; } };
const COLS = /^[a-z_,]+$/;
// como auth.users de Supabase (para que el servidor sepa el correo de cada cuenta)
const ponerCorreo = (id, correo) => pool.query("insert into auth.users (id, email) values ($1, $2) on conflict (id) do update set email = excluded.email", [id, correo]);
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
    const datosAuth = (() => { try { return JSON.parse(body || "{}"); } catch { return {}; } })();
    if (u.pathname === "/auth/v1/signup") {
      const id = crypto.randomUUID();
      if (datosAuth.email && hayQueConfirmar(String(datosAuth.email).toLowerCase())) {
        const correo = String(datosAuth.email).toLowerCase(), c = cuentas.get(correo);
        if (c && !c.sinConfirmar) return send(200, { id, email: correo, identities: [] });
        if (!c) { cuentas.set(correo, { id, clave: datosAuth.password, sinConfirmar: true }); porId.set(id, correo); await ponerCorreo(id, correo); }
        mandados.set(correo, "signup");
        return send(200, { ...usuario(cuentas.get(correo).id), identities: [{ id: "x" }], confirmation_sent_at: new Date().toISOString() });
      }
      if (datosAuth.email) {
        const correo = String(datosAuth.email).toLowerCase();
        if (cuentas.has(correo)) return send(422, { code: 422, error_code: "user_already_exists", msg: "User already registered" });
        if (String(datosAuth.password || "").length < 6) return send(422, { code: 422, error_code: "weak_password", msg: "Password should be at least 6 characters." });
        cuentas.set(correo, { id, clave: datosAuth.password }); porId.set(id, correo); await ponerCorreo(id, correo);
      }
      return send(200, sesionDe(id));
    }
    if (u.pathname === "/auth/v1/token" && u.searchParams.get("grant_type") === "password") {
      const c = cuentas.get(String(datosAuth.email || "").toLowerCase());
      if (!c || c.clave !== datosAuth.password) return send(400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
      if (c.sinConfirmar) return send(400, { code: 400, error_code: "email_not_confirmed", msg: "Email not confirmed" });
      return send(200, sesionDe(c.id));
    }
    if (u.pathname === "/auth/v1/recover") { const correo = String(datosAuth.email).toLowerCase(); if (cuentas.has(correo)) mandados.set(correo, "recovery"); return send(200, {}); }
    if (u.pathname === "/auth/v1/resend") { mandados.set(String(datosAuth.email).toLowerCase(), datosAuth.type); return send(200, {}); }
    if (u.pathname === "/auth/v1/verify") {
      const correo = String(datosAuth.email).toLowerCase(), c = cuentas.get(correo);
      if (!c || datosAuth.token !== OTP || mandados.get(correo) !== datosAuth.type) return send(403, { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" });
      mandados.delete(correo); delete c.sinConfirmar;
      return send(200, sesionDe(c.id));
    }
    if (u.pathname === "/auth/v1/logout") return send(204);
    if (u.pathname.startsWith("/auth/v1/user")) {
      const s = subDe(req);
      if (req.method === "PUT") {
        // pasar un usuario anónimo a cuenta: conserva el mismo usuario
        if (datosAuth.email) {
          const correo = String(datosAuth.email).toLowerCase();
          if (cuentas.has(correo) && cuentas.get(correo).id !== s) return send(422, { code: 422, error_code: "email_exists", msg: "A user with this email address has already been registered" });
          const antes = cuentas.get(porId.get(s)) || {};
          if (porId.has(s)) cuentas.delete(porId.get(s));
          cuentas.set(correo, { id: s, clave: antes.clave }); porId.set(s, correo); await ponerCorreo(s, correo);
        }
        if (datosAuth.password) { const c = cuentas.get(porId.get(s)); if (c && c.clave === datosAuth.password) return send(422, { code: 422, error_code: "same_password", msg: "New password should be different from the old password." }); if (c) c.clave = datosAuth.password; }
      }
      return send(200, usuario(s));
    }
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
