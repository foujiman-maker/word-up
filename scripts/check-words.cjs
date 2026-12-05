// Checks data/words.csv and data/lessons.csv after editing.
// Usage (from the app folder):  node scripts/check-words.cjs
const fs = require("fs"), path = require("path");
const { loadData } = require("../js/csv.js");
const root = path.join(__dirname, "..");
const d = loadData(fs.readFileSync(path.join(root, "data/words.csv"), "utf8"), fs.readFileSync(path.join(root, "data/lessons.csv"), "utf8"));
console.log(`คำศัพท์ที่ใช้ได้: ${d.W.length} คำ · ${d.lessons.length} บท · ${d.levels.length} ระดับ`);
d.levels.forEach(l => console.log(`  ระดับ ${l.level}: ` + l.lessons.map(n => `บท ${n} (${d.lessons.find(L => L.lesson === n).words.length})`).join(", ")));
if (d.problems.length) { console.log(`\nพบปัญหา ${d.problems.length} จุด (แถวเหล่านี้จะไม่แสดงในแอป):`); d.problems.forEach(p => console.log("  - " + p)); process.exitCode = 1; }
else console.log("\nไม่พบปัญหา ✅");
