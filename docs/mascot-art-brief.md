# คำบรรยายรูปตัวการ์ตูน Word Up (ร่างที่ 2–4 และของตกแต่ง)

ใช้คู่กับเอกสารออกแบบ `docs/superpowers/specs/2026-12-08-word-up-mascot-levels-design.md`

## วิธีใช้

1. เปิดเครื่องมือสร้างรูปที่ใช้ทำตัวการ์ตูนตัวแรก
2. ถ้าเครื่องมือรับรูปอ้างอิงได้ ให้แนบรูปตัวแรก (`climber-original.webp`) ทุกครั้ง ทุกร่างจะได้เป็นตัวเดียวกัน
3. วาง **ส่วนสไตล์กลาง** ไว้ก่อน แล้วต่อด้วยคำบรรยายของรูปที่ต้องการ คำบรรยายเป็นภาษาอังกฤษ เพราะเครื่องมือส่วนใหญ่เข้าใจได้ดีกว่า
4. ถ้าได้รูปที่มีพื้นหลังขาว ส่งมาได้เลย ผมตัดพื้นหลังให้เอง

**ได้รูปแล้วส่งมาในแชตได้เลย** ผมจะย่อรูป ตั้งชื่อไฟล์ และวางเข้าแอปให้

---

## ส่วนสไตล์กลาง (ใส่ทุกรูป)

```
Same character and art style as the reference image: a cute cartoon mascot whose body is a sheet of
yellow paper (#FDB913) with a folded top-left corner, thick dark navy outlines (#14142B), a happy
determined face (angled eyebrows, big shiny black eyes, open smiling mouth with a coral tongue),
blue cartoon gloves (#1E50E6), coral-red sneakers with cream soles (#FF5F4F), simple flat colors,
no gradients, no text. Full body, dynamic pose stepping up to the right like climbing a stair.
Thick cream sticker outline (#FFF6E0) around the whole figure. Transparent background, centered,
square image.
```

---

## ร่างที่ 2: สมุดบาง (Lv.10–24) → ไฟล์ `stage-notebook`

**ภาพที่ต้องการ:** ตัวเดิม แต่ตัวเป็นสมุดบางเล่มเล็กแทนกระดาษแผ่นเดียว ดูโตขึ้นนิดหนึ่งและมั่นใจขึ้น

```
Evolution stage 2 of the same mascot: the body is now a slim spiral notebook instead of a single
sheet — still mostly yellow, with a dark spiral binding along the left edge and 3–4 thin page edges
visible on the right side. Slightly taller and more confident than the paper version, chest out,
one gloved fist raised. Same face, gloves and sneakers.
```

---

## ร่างที่ 3: หนังสือปกแข็ง (Lv.25–49) → ไฟล์ `stage-book`

**ภาพที่ต้องการ:** ตัวเป็นหนังสือหนาปกแข็ง มีริบบิ้นที่คั่นห้อยลงมา ดูแข็งแรงและเก่งขึ้น

```
Evolution stage 3 of the same mascot: the body is now a thick hardcover book standing upright —
yellow cover with a darker yellow spine on the left, a visible stack of cream pages on the right
edge, and a red ribbon bookmark hanging from the top. A small simple "W" with an up-arrow embossed
on the cover. Stronger, heroic pose, both gloved fists up. Same face, gloves and sneakers.
```

---

## ร่างที่ 4: หนังสือทองมีปีก (Lv.50 ขึ้นไป) → ไฟล์ `stage-golden`

**ภาพที่ต้องการ:** ร่างสุดท้าย หนังสือสีทองเปล่งประกาย มีปีกเล็กสีขาว ดูหรูแต่ยังน่ารัก

```
Final evolution stage 4 of the same mascot: the body is a thick, glowing golden hardcover book
(gold #F5B700 with lighter gold highlights drawn as flat shapes), small white feathered wings on
its back, a few four-point sparkles around it, the "W" up-arrow emblem on the cover. Proud,
triumphant pose, floating slightly above the ground. Same face, gloves and sneakers. Still flat
cartoon style with thick navy outlines and the cream sticker border.
```

---

## ของตกแต่ง 8 ชิ้น

ทำ**แยกชิ้น ไม่มีตัวการ์ตูน** ผมจะวางทับบนตัวการ์ตูนเองในทุกร่าง ใช้ส่วนสไตล์นี้แทนส่วนสไตล์กลาง:

```
A single cartoon accessory sticker in the same flat style as the reference mascot: thick dark navy
outlines (#14142B), flat colors, no gradients, thick cream sticker outline (#FFF6E0), no character,
no text, transparent background, centered, square image, front view.
```

แล้วต่อด้วยคำบรรยายของชิ้นนั้น:

| เลเวล | ไฟล์ | ของ | คำบรรยาย |
|---|---|---|---|
| 3 | `gear-headband` | ผ้าคาดหัวสีแดง | `A red sports headband tied with two short tails flying to the side.` |
| 6 | `gear-pencil` | ดินสอ | `A short yellow pencil with a pink eraser and a sharpened tip, tilted 45 degrees.` |
| 8 | `gear-glasses` | แว่นกลม | `Round smart glasses with thick dark frames and light blue lenses with a white shine.` |
| 12 | `gear-scarf` | ผ้าพันคอ | `A cozy striped scarf in blue and cream, wrapped in a loop with one end hanging down.` |
| 15 | `gear-cap` | หมวกบัณฑิต | `A navy graduation cap (mortarboard) with a yellow tassel.` |
| 20 | `gear-medal` | เหรียญทอง | `A round gold medal with a star in the middle on a short blue-and-red ribbon.` |
| 30 | `gear-cape` | ผ้าคลุมฮีโร่ | `A short red superhero cape seen from the front, flowing to one side, with a small gold clasp.` |
| 40 | `gear-crown` | มงกุฎ | `A small golden crown with three points and a blue gem in the middle.` |

---

## เช็กก่อนส่ง

- หน้าตา ถุงมือ และรองเท้าเหมือนตัวแรก ไม่ใช่ตัวใหม่
- เส้นขอบหนาสีกรมท่า และมีขอบครีมรอบตัว
- ไม่มีตัวหนังสือในรูป ยกเว้นสัญลักษณ์ W บนปกร่างที่ 3–4
- พื้นหลังโปร่งใส หรือขาวล้วน
- ขนาดอย่างน้อย 512 × 512 px
