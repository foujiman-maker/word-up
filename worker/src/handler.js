/* Word Up leaderboard — the web layer: routes, CORS, admin password, Turnstile. (Entry point: index.js)
   Bindings (wrangler.toml / secrets): DB (D1), ADMIN_PASSWORD, TURNSTILE_SECRET, IP_SALT, ALLOWED_ORIGIN (optional). */
import Game from "./game.cjs";
import WORDS from "./words.generated.cjs";

const MAX_BODY = 4096;

function cors(env) {
  return {
    "access-control-allow-origin": env.ALLOWED_ORIGIN || "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, x-admin-password",
    "access-control-max-age": "86400"
  };
}
const json = (env, status, body) => new Response(JSON.stringify(body), {
  status, headers: Object.assign({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }, cors(env))
});

// Constant-time compare so the admin password can't be guessed by timing.
function same(a, b) {
  a = String(a || ""); b = String(b || "");
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

export async function handle(req, env, opts = {}) {
  const url = new URL(req.url), path = url.pathname.replace(/\/+$/, "");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(env) });

  const doFetch = opts.fetch || fetch;
  const ip = req.headers.get("CF-Connecting-IP") || "";
  const game = Game.createGame({
    db: env.DB, words: WORDS, now: opts.now, salt: env.IP_SALT || "",
    verifyTurnstile: async (token, remoteip) => {
      if (!env.TURNSTILE_SECRET) return true;   // local development
      if (!token) return false;
      const form = new FormData();
      form.append("secret", env.TURNSTILE_SECRET); form.append("response", String(token));
      if (remoteip) form.append("remoteip", remoteip);
      try { const r = await doFetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form }); return (await r.json()).success === true; }
      catch (e) { return false; }
    }
  });

  const routes = {
    "POST /api/run/start": b => game.start({ device: b.device, nick: b.nick, voice: b.voice, climber: b.climber, turnstile: b.turnstile, ip }),
    "POST /api/run/answer": b => game.answer({ device: b.device, run: b.run, choice: b.choice }),
    "POST /api/run/next": b => game.next({ device: b.device, run: b.run }),
    "POST /api/name": b => game.rename({ device: b.device, nick: b.nick }),
    "GET /api/board": () => game.board({ device: url.searchParams.get("device") }),
    "GET /api/admin/list": () => game.admin.list({ week: url.searchParams.get("week") }),
    "POST /api/admin/remove": b => game.admin.remove({ week: b.week, device: b.device }),
    "POST /api/admin/ban": b => game.admin.ban({ device: b.device, name: b.name }),
    "POST /api/admin/unban": b => game.admin.unban({ device: b.device, name: b.name })
  };
  const key = req.method + " " + path;
  const route = routes[key];
  if (!route) return json(env, Object.keys(routes).some(k => k.endsWith(" " + path)) ? 405 : 404, { error: "not_found" });
  if (path.startsWith("/api/admin/") && !(env.ADMIN_PASSWORD && same(req.headers.get("x-admin-password"), env.ADMIN_PASSWORD)))
    return json(env, 401, { error: "admin" });

  let body = {};
  if (req.method === "POST") {
    const text = await req.text();
    if (text.length > MAX_BODY) return json(env, 413, { error: "too_big" });
    try { body = text ? JSON.parse(text) : {}; } catch (e) { return json(env, 400, { error: "bad_json" }); }
    if (!body || typeof body !== "object") return json(env, 400, { error: "bad_json" });
  }
  try {
    const r = await route(body);
    return json(env, r.status, r.body);
  } catch (e) {
    console.error(e);
    return json(env, 500, { error: "server" });
  }
}

// Daily Cron Trigger: tidy the database.
export function cleanup(env, opts = {}) {
  return Game.createGame({ db: env.DB, words: WORDS, now: opts.now }).cleanup();
}
