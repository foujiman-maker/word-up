/* Word Up — reads the owner-editable word lists (data/words.csv, data/lessons.csv). Never throws on bad rows. */
(function (root, f) { typeof module === "object" && module.exports ? module.exports = f() : root.Csv = f(); })(this, function () {
  const MIN_WORDS = 4; // a lesson with fewer valid words is hidden

  // RFC 4180: quoted fields, "" escapes, commas/newlines inside quotes, CRLF or LF, optional BOM.
  function parseCSV(text) {
    text = String(text || "").replace(/^﻿/, "");
    const rows = []; let row = [], field = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(field); rows.push(row); row = []; field = "";
      } else field += c;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    return rows.filter(r => r.some(v => v.trim() !== ""));
  }

  // Turn rows into objects using the header row's names (any column order).
  function records(text) {
    const rows = parseCSV(text);
    if (!rows.length) return [];
    const head = rows[0].map(h => h.trim().toLowerCase());
    return rows.slice(1).map((r, i) => {
      const o = { _row: i + 2 };
      head.forEach((h, k) => { o[h] = (r[k] || "").trim(); });
      return o;
    });
  }

  const int = v => /^\d+$/.test(v) ? Number(v) : NaN;

  function loadData(wordsText, lessonsText) {
    const problems = [];
    const lessonMap = new Map();
    for (const r of records(lessonsText)) {
      const lesson = int(r.lesson), level = int(r.level);
      if (!Number.isFinite(lesson) || !Number.isFinite(level)) { problems.push(`lessons row ${r._row}: lesson and level must be numbers`); continue; }
      if (lessonMap.has(lesson)) { problems.push(`lessons row ${r._row}: duplicate lesson ${lesson}`); continue; }
      lessonMap.set(lesson, { lesson, level, title: r.title || `บทที่ ${lesson}`, emo: r.emo || "📘", words: [] });
    }

    const seen = new Set(), all = [];
    for (const r of records(wordsText)) {
      const id = int(r.id), lesson = int(r.lesson);
      if (!Number.isFinite(id)) { problems.push(`row ${r._row}: id must be a whole number`); continue; }
      if (!r.en || !r.th) { problems.push(`row ${r._row}: missing en or th`); continue; }
      if (Object.values(r).some(v => typeof v === "string" && v.includes("�"))) { problems.push(`row ${r._row}: unreadable characters — save the file as "CSV UTF-8"`); continue; }
      if (!lessonMap.has(lesson)) { problems.push(`row ${r._row}: unknown lesson ${r.lesson}`); continue; }
      if (seen.has(id)) { problems.push(`row ${r._row}: duplicate id ${id}`); continue; }
      seen.add(id);
      const L = lessonMap.get(lesson);
      all.push({ id, lesson, level: L.level, en: r.en, say: r.say || "", th: r.th, ex: r.ex || "", exth: r.exth || "", emo: r.emo || "📘" });
      L.words.push(id);
    }

    const lessons = [...lessonMap.values()].sort((a, b) => a.lesson - b.lesson).filter(L => {
      if (L.words.length >= MIN_WORDS) return true;
      if (L.words.length) problems.push(`lesson ${L.lesson}: only ${L.words.length} valid words, hidden`);
      return false;
    });
    const visible = new Set(lessons.map(L => L.lesson));
    const W = all.filter(w => visible.has(w.lesson));
    const lv = new Map();
    for (const L of lessons) { if (!lv.has(L.level)) lv.set(L.level, []); lv.get(L.level).push(L.lesson); }
    const levels = [...lv.entries()].sort((a, b) => a[0] - b[0]).map(([level, ls]) => ({ level, lessons: ls }));
    return { levels, lessons, W, problems };
  }

  // data/phrases.csv: id,group,emo,en,th,situation_th → situations in file order. Ids become "p<id>".
  function loadPhrases(text) {
    const problems = [], groups = [], byName = new Map(), seen = new Set();
    for (const r of records(text)) {
      const id = int(r.id);
      if (!Number.isFinite(id)) { problems.push(`phrases row ${r._row}: id must be a whole number`); continue; }
      if (!r.en || !r.th || !r.group) { problems.push(`phrases row ${r._row}: missing group, en or th`); continue; }
      if (Object.values(r).some(v => typeof v === "string" && v.includes("�"))) { problems.push(`phrases row ${r._row}: unreadable characters — save the file as "CSV UTF-8"`); continue; }
      if (seen.has(id)) { problems.push(`phrases row ${r._row}: duplicate id ${id}`); continue; }
      seen.add(id);
      if (!byName.has(r.group)) { byName.set(r.group, groups.length); groups.push({ name: r.group, emo: r.emo || "💬", items: [] }); }
      const gi = byName.get(r.group), G = groups[gi];
      G.items.push({ id: "p" + id, en: r.en, th: r.th, sit: r.situation_th || "", emo: G.emo, group: gi });
    }
    return { groups, problems };
  }

  return { parseCSV, loadData, loadPhrases, MIN_WORDS };
});
