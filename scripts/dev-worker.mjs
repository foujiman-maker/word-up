// Runs the leaderboard server on this computer (no Cloudflare account needed), for trying the app.
//   node scripts/dev-worker.mjs [port]      → http://localhost:8787  (admin password: dev)
// Data lives in memory and is gone when this stops. No Turnstile check.
import http from "node:http";
import { createRequire } from "node:module";
import { handle } from "../worker/src/handler.js";
const require = createRequire(import.meta.url);
const { fakeD1 } = require("../tests/helpers/fake-d1.cjs");

const port = Number(process.argv[2]) || 8787;
const env = { DB: fakeD1(), ADMIN_PASSWORD: "dev", IP_SALT: "dev" };

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  headers.set("CF-Connecting-IP", req.socket.remoteAddress || "");
  const r = await handle(new Request("http://localhost:" + port + req.url, { method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : body }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, () => console.log(`Word Up leaderboard (dev) on http://localhost:${port}`));
