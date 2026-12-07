/* Word Up leaderboard — game rules on the server. The server holds the answer and the clock,
   so a phone can only climb by answering right in time. Storage is a D1-like `db`
   (Cloudflare D1 in production, node:sqlite in tests). Every call returns {status, body}. */
const Core = require("../../js/core.js");
const { isRude } = require("./badwords.cjs");

const HOUR = 3600e3, DAY = 24 * HOUR, BKK = 7 * HOUR;
const LIMIT = 10000, LISTEN_LIMIT = 13000, GRACE = 2000;
const TOP = 50, RUNS_PER_HOUR_DEVICE = 30, RUNS_PER_HOUR_IP = 300, NAME_KEEP = 30 * DAY, RENAME_WAIT = DAY;
const CLIMBERS = ["🧗", "🐱", "🦊", "🐼", "🤖", "🦄"];

/* ---- pure helpers ---- */
function weekStart(ms) {
  const d = new Date(ms + BKK), back = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back) - BKK;
}
const weekKey = ms => new Date(weekStart(ms) + BKK).toISOString().slice(0, 10);
const weekEnds = ms => weekStart(ms) + 7 * DAY;

function checkName(raw) {
  const name = String(raw || "").trim().replace(/\s+/g, " ");
  const len = [...name].length;
  if (len < 2 || len > 16) return { ok: false, reason: "length" };
  if (!/^[฀-๿A-Za-z0-9 _-]+$/.test(name)) return { ok: false, reason: "chars" };
  const key = name.toLowerCase().replace(/[ _-]/g, "");
  if ([...key].length < 2) return { ok: false, reason: "length" };
  if (isRude(name)) return { ok: false, reason: "rude" };
  return { ok: true, name, key };
}

// Answer timings (ms) that look like a bot.
function flagsOf(times) {
  if (times.length >= 15) {
    const s = [...times].sort((a, b) => a - b), mid = s[Math.floor(s.length / 2)];
    if (mid < 800) return true;
  }
  let streak = 0;
  for (const t of times) { streak = t < 500 ? streak + 1 : 0; if (streak >= 10) return true; }
  if (times.length >= 20) {
    const m = times.reduce((a, b) => a + b, 0) / times.length;
    const sd = Math.sqrt(times.reduce((a, b) => a + (b - m) ** 2, 0) / times.length);
    if (sd < 150) return true;
  }
  return false;
}

const ok = body => ({ status: 200, body });
const err = (status, error) => ({ status, body: { error } });
const validDevice = d => typeof d === "string" && /^[A-Za-z0-9-]{16,64}$/.test(d);
const validRun = r => typeof r === "string" && r.length <= 64;

async function sha(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join("");
}

function createGame({ db, words, now = Date.now, rand = Math.random, verifyTurnstile = async () => true, salt = "" }) {
  const q1 = (sql, ...a) => db.prepare(sql).bind(...a).first();
  const qa = async (sql, ...a) => (await db.prepare(sql).bind(...a).all()).results;
  const run = (sql, ...a) => db.prepare(sql).bind(...a).run();
  const byId = new Map(words.map(w => [w.id, w]));

  async function bump(key, hour) {
    await run("INSERT INTO rate (key, hour, n) VALUES (?, ?, 1) ON CONFLICT(key, hour) DO UPDATE SET n = n + 1", key, hour);
    return (await q1("SELECT n FROM rate WHERE key = ? AND hour = ?", key, hour)).n;
  }

  async function device(id) {
    return await q1("SELECT * FROM devices WHERE device = ?", id) || { device: id, name_key: null, renamed_at: null, best: 0, banned: 0, active_run: null };
  }

  // Gives this device the name, or says why not.
  async function claim(dev, nick, t) {
    const c = checkName(nick);
    if (!c.ok) return { error: "name_" + c.reason };
    const row = await q1("SELECT * FROM names WHERE name_key = ?", c.key);
    if (row && row.banned) return { error: "name_banned" };
    if (row && row.device !== dev.device && row.last_used > t - NAME_KEEP) return { error: "name_taken" };
    if (dev.name_key && dev.name_key !== c.key && dev.renamed_at && dev.renamed_at > t - RENAME_WAIT) return { error: "rename_wait" };
    if (row && row.device && row.device !== dev.device) await run("UPDATE devices SET name_key = NULL WHERE device = ? AND name_key = ?", row.device, c.key);   // old owner lets go
    if (dev.name_key && dev.name_key !== c.key) await run("DELETE FROM names WHERE name_key = ? AND device = ? AND banned = 0", dev.name_key, dev.device);
    await run(`INSERT INTO names (name_key, display, device, last_used) VALUES (?, ?, ?, ?)
               ON CONFLICT(name_key) DO UPDATE SET display = excluded.display, device = excluded.device, last_used = excluded.last_used`, c.key, c.name, dev.device, t);
    const renamed = dev.name_key !== c.key ? t : dev.renamed_at || null;   // a new or changed name starts the 24 h wait
    await run(`INSERT INTO devices (device, name_key, renamed_at) VALUES (?, ?, ?)
               ON CONFLICT(device) DO UPDATE SET name_key = excluded.name_key, renamed_at = excluded.renamed_at`, dev.device, c.key, renamed);
    dev.name_key = c.key; dev.renamed_at = renamed;
    return { name: c.name };
  }

  function newQuestion(st, t) {
    const step = st.step + 1;
    const pool = Core.climbPool(words, step, st.used);
    const w = pool[Math.floor(rand() * pool.length)];
    const type = Core.climbTypeEndless(step, st.voice, rand);
    const band = words.filter(x => (x.level || 1) <= Core.climbBand(step));
    const opts = Core.shuffle([w, ...Core.optionsFor(w, type, [band, words])]);
    const view = Core.questionView(w, type, opts);
    st.cur = { id: w.id, answer: opts.indexOf(w), view, asked: t, limit: view.t === "listen" ? LISTEN_LIMIT : LIMIT };
  }
  const showQ = (st, t) => Object.assign({}, st.cur.view, { n: st.step + 1, limit: st.cur.limit, remaining: Math.max(0, st.cur.limit - (t - st.cur.asked)) });

  // Saves run state only if nobody changed it meanwhile (a double tap can't answer twice).
  async function save(r, oldJson, st) {
    const res = await run("UPDATE runs SET state = ?, over = ?, flagged = ? WHERE id = ? AND state = ?",
      JSON.stringify(st), st.over ? 1 : 0, st.flagged ? 1 : 0, r.id, oldJson);
    return res.meta.changes === 1;
  }

  async function rankOf(week, dev) {
    const me = await q1("SELECT best, reached_at FROM scores WHERE week = ? AND device = ?", week, dev);
    if (!me) return null;
    // Counts scores only (index scan, no joins): banning a phone or a name deletes its scores for the week.
    const above = await q1("SELECT COUNT(*) AS n FROM scores WHERE week = ? AND (best > ? OR (best = ? AND reached_at < ?))", week, me.best, me.best, me.reached_at);
    return { rank: above.n + 1, best: me.best };
  }

  async function finish(r, st) {
    const week = r.week, rk = await rankOf(week, r.device), dev = await device(r.device);
    return { step: st.step, rank: rk ? rk.rank : null, weekBest: rk ? rk.best : 0, allTime: dev.best, newRecord: st.step > (st.prevBest || 0) && st.step > 0, missed: st.miss };
  }

  async function loadRun(deviceId, runId) {
    if (!validDevice(deviceId) || !validRun(runId)) return { e: err(400, "bad_input") };
    const r = await q1("SELECT * FROM runs WHERE id = ? AND device = ?", runId, deviceId);
    if (!r) return { e: err(404, "no_run") };
    return { r, json: r.state, st: JSON.parse(r.state) };
  }

  return {
    async start({ device: id, nick, voice, climber, turnstile, ip }) {
      if (!validDevice(id)) return err(400, "bad_input");
      const t = now(), dev = await device(id);
      if (dev.banned) return err(403, "banned");
      if (!(await verifyTurnstile(turnstile, ip))) return err(403, "turnstile");
      const hour = Math.floor(t / HOUR);
      if (await bump("d:" + id, hour) > RUNS_PER_HOUR_DEVICE) return err(429, "too_many");
      if (ip && await bump("i:" + await sha(salt + ip), hour) > RUNS_PER_HOUR_IP) return err(429, "too_many");
      const c = await claim(dev, nick, t);
      if (c.error) return err(c.error === "rename_wait" ? 429 : c.error === "name_taken" ? 409 : 400, c.error);
      // one run at a time: close the previous one (its score is already saved)
      await run("UPDATE runs SET over = 1 WHERE device = ? AND over = 0", id);
      const st = Object.assign(Core.climbStart(), { voice: !!voice, climber: CLIMBERS.includes(climber) ? climber : CLIMBERS[0], times: [], prevBest: dev.best, cur: null, flagged: false });
      st.miss = [];
      newQuestion(st, t);
      const runId = crypto.randomUUID();
      await run("INSERT INTO runs (id, device, week, state, created_at) VALUES (?, ?, ?, ?, ?)", runId, id, weekKey(t), JSON.stringify(st), t);
      return ok({ run: runId, name: c.name, step: 0, hearts: st.hearts, question: showQ(st, t) });
    },

    async answer({ device: id, run: runId, choice }) {
      const L = await loadRun(id, runId); if (L.e) return L.e;
      const { r, json, st } = L, t = now();
      if (!Number.isInteger(choice) || choice < -1 || choice > 3) return err(400, "bad_input");   // -1 = time ran out
      if (r.over || st.over) return err(409, "over");
      if (!st.cur) return err(409, "no_question");
      const elapsed = t - st.cur.asked, late = elapsed > st.cur.limit + GRACE;
      const right = !late && choice === st.cur.answer, cur = st.cur;
      st.times.push(Math.min(elapsed, cur.limit + GRACE));
      Core.climbAnswer(st, { id: cur.id }, right);
      st.miss = st.miss.map(m => typeof m === "object" ? m.id : m);
      st.cur = null;
      if (flagsOf(st.times)) st.flagged = true;
      if (!(await save(r, json, st))) return err(409, "no_question");
      if (right) {
        await run(`INSERT INTO scores (week, device, best, reached_at, climber, run_id) VALUES (?, ?, ?, ?, ?, ?)
                   ON CONFLICT(week, device) DO UPDATE SET best = excluded.best, reached_at = excluded.reached_at, climber = excluded.climber, run_id = excluded.run_id, flagged = 0
                   WHERE excluded.best > scores.best`, r.week, id, st.step, t, st.climber, r.id);
        await run("UPDATE devices SET best = ? WHERE device = ? AND best < ?", st.step, id, st.step);
      }
      if (st.flagged) await run("UPDATE scores SET flagged = 1 WHERE week = ? AND device = ? AND run_id = ?", r.week, id, r.id);
      const body = { ok: right, late, correct: cur.answer, wordId: cur.id, step: st.step, hearts: st.hearts, combo: st.combo, over: st.over };
      if (st.over) {
        body.result = await finish(r, st);
        await run("UPDATE names SET last_used = ? WHERE name_key = (SELECT name_key FROM devices WHERE device = ?)", t, id);
      }
      return ok(body);
    },

    async next({ device: id, run: runId }) {
      const L = await loadRun(id, runId); if (L.e) return L.e;
      const { r, json, st } = L, t = now();
      if (r.over || st.over) return err(409, "over");
      if (st.cur) return ok({ step: st.step, hearts: st.hearts, question: showQ(st, t) });   // same question, same clock
      newQuestion(st, t);
      if (!(await save(r, json, st))) return err(409, "busy");
      return ok({ step: st.step, hearts: st.hearts, question: showQ(st, t) });
    },

    async board({ device: id }) {
      const t = now(), week = weekKey(t);
      const rows = await qa(`SELECT s.best, s.climber, n.display AS name FROM scores s
                             JOIN devices d ON d.device = s.device JOIN names n ON n.name_key = d.name_key AND n.banned = 0
                             WHERE s.week = ? AND d.banned = 0 ORDER BY s.best DESC, s.reached_at ASC LIMIT ${TOP}`, week);
      const body = { week, resetsAt: weekEnds(t), top: rows.map((x, i) => ({ rank: i + 1, name: x.name, best: x.best, climber: x.climber || CLIMBERS[0] })), me: null };
      if (validDevice(id)) {
        const dev = await device(id), rk = await rankOf(week, id);
        const nm = dev.name_key && await q1("SELECT display FROM names WHERE name_key = ? AND banned = 0", dev.name_key);
        body.me = { rank: rk ? rk.rank : null, best: rk ? rk.best : 0, allTime: dev.best, name: nm ? nm.display : null };
      }
      return ok(body);
    },

    async rename({ device: id, nick }) {
      if (!validDevice(id)) return err(400, "bad_input");
      const dev = await q1("SELECT * FROM devices WHERE device = ?", id);
      if (!dev) return err(403, "play_first");   // names come with a ranked start (Turnstile + rate limits), so they can't be squatted
      if (dev.banned) return err(403, "banned");
      const c = await claim(dev, nick, now());
      if (c.error) return err(c.error === "rename_wait" ? 429 : c.error === "name_taken" ? 409 : 400, c.error);
      return ok({ name: c.name });
    },

    // Daily (Cron Trigger): forget old rate counters and runs so the database stays small.
    async cleanup() {
      const t = now();
      await run("DELETE FROM rate WHERE hour < ?", Math.floor(t / HOUR) - 2);
      await run("DELETE FROM runs WHERE created_at < ?", t - 14 * DAY);
      return ok({ cleaned: true });
    },

    admin: {
      async list({ week }) {
        week = week || weekKey(now());
        const rows = await qa(`SELECT s.device, s.best, s.reached_at, s.flagged, s.climber, n.display AS name, d.banned
                               FROM scores s LEFT JOIN devices d ON d.device = s.device LEFT JOIN names n ON n.name_key = d.name_key
                               WHERE s.week = ? ORDER BY s.best DESC, s.reached_at ASC LIMIT 200`, week);
        const banned = await qa("SELECT display FROM names WHERE banned = 1");
        return ok({ week, rows, bannedNames: banned.map(b => b.display) });
      },
      async remove({ week, device: id }) {
        await run("DELETE FROM scores WHERE week = ? AND device = ?", week, id);
        return ok({ removed: true });
      },
      async ban({ device: id, name }) {
        if (id) {
          await run("INSERT INTO devices (device, banned) VALUES (?, 1) ON CONFLICT(device) DO UPDATE SET banned = 1", id);
          await run("DELETE FROM scores WHERE device = ? AND week = ?", id, weekKey(now()));
        }
        if (name) {
          const c = checkName(name), key = c.key || String(name).toLowerCase().replace(/[ _-]/g, "");
          await run(`INSERT INTO names (name_key, display, device, last_used, banned) VALUES (?, ?, NULL, ?, 1)
                     ON CONFLICT(name_key) DO UPDATE SET banned = 1, device = NULL`, key, c.name || name, now());
          await run("DELETE FROM scores WHERE week = ? AND device IN (SELECT device FROM devices WHERE name_key = ?)", weekKey(now()), key);
          await run("UPDATE devices SET name_key = NULL WHERE name_key = ?", key);
        }
        return ok({ banned: true });
      },
      async unban({ device: id, name }) {
        if (id) await run("UPDATE devices SET banned = 0 WHERE device = ?", id);
        if (name) await run("DELETE FROM names WHERE name_key = ? AND banned = 1", String(name).toLowerCase().replace(/[ _-]/g, ""));
        return ok({ unbanned: true });
      }
    }
  };
}

module.exports = { createGame, weekKey, weekEnds, checkName, flagsOf };
