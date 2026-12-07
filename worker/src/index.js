/* Word Up leaderboard — Cloudflare Worker entry. Only the default export lives here:
   Workers treats every named export of the entry module as an entrypoint. */
import { handle, cleanup } from "./handler.js";

export default {
  fetch: (req, env) => handle(req, env),
  scheduled: (event, env, ctx) => ctx.waitUntil(cleanup(env))
};
