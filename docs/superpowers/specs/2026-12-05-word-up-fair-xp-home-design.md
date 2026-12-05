# Word Up — fair XP and a home screen (short design)

Date: 2026-12-05 · Status: approved in chat ("ตรง ทำเลย")

## Why
1. Students can farm XP without limit: every flashcard rating gives XP (+5 / +1) and the
   deck never ends; the quiz can be retaken for +10 per correct answer; the daily goal
   counts every tap. XP and the goal must reflect real learning.
2. Opening the app lands straight in the lesson list, which doesn't feel like a complete
   app. Students need a home screen.

## Decided (owner approved the proposal shown in chat)
- **XP once per word per day:** flashcard "จำได้" +5 the first time that word is rated
  "จำได้" today; repeats 0. "ยังจำไม่ได้" never gives XP. Leitner boxes still move every time.
- **Tests and quiz:** a correct answer +10 the first time that word is answered correctly
  today (shared by quiz tab, lesson tests, skip tests); wrong 0.
- **Lesson pass bonus +50, once per lesson** (first pass only).
- **Daily goal counts distinct words practised today** (any rating, answer or speaking
  pass), not taps. `days[date]` stores that count, so streak and the 7-day chart follow.
- Speaking pass stays +8 once per word ever.
- **Home screen is the first tab** (sketch approved): greeting (with nickname if set),
  streak + XP, a goal ring "x/goal คำ", a "เรียนต่อ บทที่ n" card, three quick actions
  (ทบทวน · แบบทดสอบ · ฝึกพูด), and a progress card (lessons x/total, words mastered)
  that opens stats. The lesson list becomes its own tab (บทเรียน).

## My calls
- Skip test pass bonus: +100 once per level (mirrors the lesson bonus, avoids 10×50 for
  one test).
- Tabs: หน้าหลัก · บทเรียน · แบบทดสอบ · ฝึกพูด · สถิติ (5 tabs). On the home tab the
  header's small greeting and goal bar are hidden (the home screen shows them larger).
- Results screens show XP actually earned, e.g. "+30 XP" or "+0 XP (ได้ XP คำนี้แล้ววันนี้)".
- State: `today = {date, cards:{}, quiz:{}, practiced:{}}`, reset when the date changes;
  older saved states migrate with an empty `today`.

## Not in scope
Word of the day, leaderboards, changing XP amounts for speaking.
