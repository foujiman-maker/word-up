# Self-record on the speaking page — short design

**Why:** learners want to hear their own voice and compare it with the model voice. The speech-check mic only turns speech into text; nothing can be replayed.

**Approved approach (ก.):** a separate record button under the speech-check mic.
Rejected (ข.): recording during the speech check. Many Android phones do not let both use the mic at once.

## Behaviour
- Idle: `🎙 อัดเสียงตัวเอง`. Recording: `■ หยุดอัด 0:0N`, stops by itself after 5 s. After stopping: `▶ ฟังเสียงฉัน` and `🔁 เทียบกับต้นแบบ` (model voice first, then own voice).
- One mic user at a time:
  - Starting a recording cancels a speech-check round.
  - Pressing the speech-check mic while recording stops the recording first.
- The clip is kept in memory only. It is dropped (object URL revoked) when the word changes, when the word list is rebuilt, or when the learner leaves the speaking view. It is never saved or sent anywhere.
- Mic tracks are stopped as soon as recording ends, so the device mic light goes off.
- Mic permission denied: "ยังไม่ได้อนุญาตไมโครโฟน — เปิดสิทธิ์ไมค์ในการตั้งค่าเบราว์เซอร์แล้วลองใหม่". Other failures: "อัดเสียงในเครื่องนี้ไม่ได้".
- No `MediaRecorder` or `getUserMedia`: the record controls are hidden; the rest of the page works as before.
- Recording gives no XP and changes no review, unlock or progress state.
- Reduced motion: the recording indicator does not pulse.

## Left to the builder
Markup classes, timer implementation, the audio element.
