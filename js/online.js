/* Word Up — online leaderboard client. Shared by the browser (window.Online) and Node tests.
   Owner settings: after deploying the leaderboard server, put its address and your Turnstile site key here
   (see README-ติดตั้ง.md → "ตารางอันดับออนไลน์"), then bump CACHE in sw.js. Empty API_URL = offline climb only. */
(function (root, f) { typeof module === "object" && module.exports ? module.exports = f() : root.Online = f(); })(this, function () {
  const CONFIG = {
    API_URL: "",            // e.g. "https://wordup-board.yourname.workers.dev"
    TURNSTILE_SITEKEY: ""   // from Cloudflare → Turnstile → your widget
  };

  // A random id for this phone (no personal data). Lets the server keep the name and best score.
  function deviceId(store) {
    const KEY = "wordup-device";
    let id = null;
    try { id = store && store.getItem(KEY); } catch (e) {}
    if (!/^wu-[0-9a-f]{32}$/.test(id || "")) {
      const b = new Uint8Array(16); crypto.getRandomValues(b);
      id = "wu-" + [...b].map(x => x.toString(16).padStart(2, "0")).join("");
      try { store && store.setItem(KEY, id); } catch (e) {}
    }
    return id;
  }

  // Remembers the open ranked run, so a reload (or the phone closing the app) can carry on with it.
  function runMemory(store) {
    const KEY = "wordup-ranked-run";
    return {
      get() { try { const v = store && store.getItem(KEY); return typeof v === "string" && v && v.length <= 64 ? v : null; } catch (e) { return null; } },
      set(id) { try { store && store.setItem(KEY, id); } catch (e) {} },
      clear() { try { store && store.setItem(KEY, ""); } catch (e) {} }
    };
  }

  function client({ base, fetch: doFetch = (...a) => fetch(...a), timeout = 12000 }) {
    const root = String(base).replace(/\/+$/, "");
    async function call(method, path, body) {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
      try {
        const r = await doFetch(root + path, {
          method, signal: ctl.signal,
          headers: body ? { "content-type": "application/json" } : undefined,
          body: body ? JSON.stringify(body) : undefined
        });
        let data = {};
        try { data = await r.json(); } catch (e) {}
        return { ok: r.ok, status: r.status, body: data || {} };
      } catch (e) {
        return { ok: false, offline: true, status: 0, body: {} };
      } finally { clearTimeout(timer); }
    }
    return {
      start: b => call("POST", "/api/run/start", b),
      answer: b => call("POST", "/api/run/answer", b),
      next: b => call("POST", "/api/run/next", b),
      rename: b => call("POST", "/api/name", b),
      board: device => call("GET", "/api/board?device=" + encodeURIComponent(device))
    };
  }

  const TEXT = {
    name_taken: "ชื่อนี้มีคนใช้แล้ว ลองชื่ออื่นนะ",
    name_rude: "ชื่อนี้ใช้ไม่ได้ ลองชื่อที่สุภาพกว่านี้นะ",
    name_length: "ชื่อต้องยาว 2–16 ตัวอักษร",
    name_chars: "ใช้ได้แค่ตัวอักษรไทย อังกฤษ ตัวเลข เว้นวรรค _ และ -",
    name_banned: "ชื่อนี้ถูกปิดไว้ ลองชื่ออื่นนะ",
    rename_wait: "เปลี่ยนชื่อได้วันละครั้ง พรุ่งนี้ค่อยลองใหม่นะ",
    banned: "เครื่องนี้ถูกระงับจากตารางอันดับ ยังฝึกปีนได้ตามปกติ",
    turnstile: "ตรวจสอบไม่ผ่าน ลองใหม่อีกครั้ง",
    too_many: "เล่นถี่เกินไป พักสักครู่แล้วค่อยกลับมานะ",
    over: "รอบนี้จบไปแล้ว",
    no_run: "ไม่พบรอบนี้แล้ว เริ่มรอบใหม่ได้เลย",
    no_question: "ข้อนี้ตอบไปแล้ว ไปข้อต่อไปกัน",
    busy: "กำลังส่งคำตอบอยู่ รอสักครู่นะ",
    bad_input: "ข้อมูลไม่ถูกต้อง ลองเริ่มรอบใหม่นะ",
    play_first: "ปีนแข่งสักรอบก่อน แล้วค่อยตั้งชื่อนะ",
    server: "เซิร์ฟเวอร์มีปัญหา ลองใหม่อีกครั้ง",
    offline: "เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่"
  };
  const errorText = code => TEXT[code] || "มีบางอย่างผิดพลาด ลองใหม่อีกครั้ง";

  return { CONFIG, deviceId, runMemory, client, errorText };
});
