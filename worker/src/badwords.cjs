// Starter list of rude words for leaderboard names. The owner can add more (one per line in the arrays).
// Matching ignores case, spaces, _ - digits used as letters (sh1t), and Thai tone marks.
const EN = ["fuck", "fuk", "shit", "bitch", "cunt", "dick", "pussy", "asshole", "nigg", "porn", "slut", "whore",
  "rape", "fag", "bastard", "penis", "vagina", "boob", "cock", "wank", "hitler", "nazi"];
const TH = ["ควย", "เหี้ย", "เหี่ย", "สัส", "สัด", "เย็ด", "หี", "แตด", "ควาย", "มึง", "ไอ้สัตว์", "อีสัตว์", "ระยำ", "ชาติหมา",
  "ส้นตีน", "จัญไร", "อีดอก", "กะหรี่", "แม่ง", "เงี่ยน", "โคตรพ่อ", "พ่อมึง", "แม่มึง", "อีเวร", "ไอ้เวร", "หน้าหี"];

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", 9: "g" };
const TONES = /[่-๋็์]/g;   // ่ ้ ๊ ๋ ็ ์
const norm = s => String(s).toLowerCase().replace(/[0-9]/g, d => LEET[d] || "").replace(TONES, "").replace(/[^a-z฀-๿]/g, "");
const LIST = [...EN, ...TH].map(norm);

const isRude = s => { const n = norm(s); return LIST.some(w => w && n.includes(w)); };
module.exports = { isRude };
