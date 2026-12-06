# Word Up — supporter perks + TikTok entry (short design)

Date: 2026-12-06 · Status: approved in chat ("ใช้ได้ ทำเลย")

## Why
The owner runs a TikTok channel teaching English with AI-made videos. Word Up is where viewers
practise, free. Viewers who like it can support the owner and get cosmetic perks — extra income,
while learning stays free for everyone.

## Decided (owner)
- Perks are **cosmetic only** (option ก); all learning content stays free.
- **PromptPay QR + honour system** (option 1): the support page shows the owner's PromptPay QR;
  after paying, the student taps "โอนแล้ว รับของขวัญ" and the perks unlock immediately. No server,
  no fees, no per-person work for the owner.
- Perks: **supporter badge 💛** (home + share card), **4 colour themes**, **choosable climber**
  (🧗 🐱 🦊 🐼 🤖 🦄), **special share-card frame**.
- Also this round: **TikTok in-app browser hint** and **direct lesson links** `?lesson=N`.

## Approaches considered (payment)
1. PromptPay + honour — free, zero admin, anyone can unlock without paying (only cosmetics lost). **Picked.**
2. PromptPay + unlock code by DM — blocks freeloaders, owner answers every supporter.
3. Ko-fi / Buy Me a Coffee — automatic, card/PayPal, 3–5 % fees, unfamiliar to Thai users.

## My calls
- Any amount, no suggested figure (owner, 2026-12-06); everyone gets the same perks. Wording thanks the
  student for words already learned and says what support pays for; no guilt or countdown pressure.
- Entry points: a support panel in Settings and a small "💛 สนับสนุน" button on home. Never a popup.
- Perks are stored under their own key (`wordup-perks-v1`) so "ล้างความคืบหน้า" keeps them.
- Perk catalogue is a list in `js/support.js`; adding a theme or climber is one line.
- Non-supporters can see the perks (locked 🔒); tapping opens the support sheet.
- The owner exports "QR รับเงิน" from their bank app to `icons/promptpay.png`. Until
  `SUPPORT.qrReady` is set to true the sheet labels the QR as a sample. Claude never handles the
  PromptPay number.
- Locked lesson link → open the current lesson instead, with a toast saying why. Unknown lesson →
  ignored. The link parameter is removed from the address after use.
- TikTok in-app browser (UA `musical_ly`, `BytedanceWebview`, `TikTok`) counts as "inapp".

## Not in scope
Real payment verification, accounts, paid content, ads.
