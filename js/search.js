/* "อยากพูดว่า…": find words and sentences already in the app from Thai or English. Pure: works offline. */
(function (root, f) { typeof module === "object" && module.exports ? module.exports = f() : root.Search = f(); })(this, function () {
  const MAX = 20;
  const THAI = /[฀-๿]/;
  // words that say "how do I say this" rather than what to say
  const FILLER = new Set(("อยาก พูด ว่า บอก ถาม จะ ต้อง ยังไง อย่างไร ยัง ไง อะไร ภาษา อังกฤษ คำ ประโยค แบบ นี้ นั้น " +
    "ครับ ค่ะ คะ นะ จ้า ไหม มั้ย หรือ ฉัน ผม เรา คุณ เขา ได้ ให้ ที่ ของ ไป มา เป็น คือ อยู่ กับ และ แล้ว ก็ หน่อย ด้วย " +
    "i a an the to do you how say is").split(" "));
  const low = s => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  const bare = s => low(s).replace(/[.,!?…“”"'’()\-]/g, "").trim();
  const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("th", { granularity: "word" }) : null;
  const tokens = q => {
    const parts = seg ? Array.from(seg.segment(q), x => x.segment) : q.split(" ");
    return [...new Set(parts.map(bare).filter(t => t.length > 1 && !FILLER.has(t)))];
  };
  const hasWord = (text, t) => (" " + text).includes(" " + t);   // English: from the start of a word

  function scoreWord(w, q, ts, thai) {
    if (thai) {
      const parts = w.th.split(/[\/,()]/).map(bare).filter(Boolean);
      if (parts.includes(q)) return 100;
      if (parts.some(p => p.startsWith(q))) return 60;
      if (bare(w.th).includes(q)) return 40;
      return ts.reduce((n, t) => n + (parts.includes(t) ? 20 : 0), 0);
    }
    const en = bare(w.en);
    if (en === q) return 100;
    if (en.startsWith(q)) return 60;
    return ts.reduce((n, t) => n + (en === t ? 20 : 0), 0);
  }

  function scorePhrase(p, q, ts, thai) {
    const main = thai ? bare(p.th) : bare(p.en), more = thai ? bare(p.sit) : "";
    const whole = thai ? main.includes(q) : hasWord(main, q);
    let n = whole ? 100 : 0, hit = 0;
    for (const t of ts) {
      if (thai ? main.includes(t) : hasWord(main, t)) { n += 10 + t.length; hit += t.length; }
      else if (more.includes(t)) { n += 4; hit += t.length; }
    }
    return whole || hit >= 3 ? n : 0;   // one two-letter scrap of a longer query is noise
  }

  // words: [{en, th}], phrases: [{en, th, sit}]; returns the best matches of each, best first
  function find(query, words, phrases) {
    const q = bare(query), thai = THAI.test(q);
    const ts = tokens(low(query));
    if (q.length < 2 || !ts.length) return { words: [], phrases: [] };
    const best = (list, score) => list.map((x, i) => [score(x, q, ts, thai), i, x]).filter(r => r[0] > 0)
      .sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, MAX).map(r => r[2]);
    return { words: best(words, scoreWord), phrases: best(phrases, scorePhrase) };
  }
  return { find, isThai: s => THAI.test(s) };
});
