/* Word Up — shareable progress card (1080×1350 PNG in style A). */
(function () {
  const W = 1080, H = 1350;
  let BLUE = "#2747d6"; const SUN = "#ffd23f", INK = "#1b2340", MUTE = "#6b7394", BG = "#f4f6fb";

  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }

  async function draw(canvas, d) {
    try { await document.fonts.load('600 60px Mitr'); await document.fonts.load('500 40px "IBM Plex Sans Thai"'); await document.fonts.ready; } catch (e) {}
    BLUE = /^#[0-9a-f]{6}$/i.test(d.color || "") ? d.color : "#2747d6";   // supporter colour theme
    canvas.width = W; canvas.height = H;
    const c = canvas.getContext("2d");
    const disp = (w, s) => `${w} ${s}px Mitr, "IBM Plex Sans Thai", sans-serif`;
    const text = (w, s) => `${w} ${s}px "IBM Plex Sans Thai", Mitr, sans-serif`;

    c.fillStyle = BG; c.fillRect(0, 0, W, H);
    // cobalt band with rounded bottom
    c.fillStyle = BLUE; rr(c, 0, -80, W, 640, 90); c.fill();
    c.fillStyle = "rgba(255,255,255,.07)";
    c.beginPath(); c.arc(960, 90, 220, 0, 7); c.fill();
    c.beginPath(); c.arc(80, 470, 140, 0, 7); c.fill();

    // logo card
    c.fillStyle = "#fff"; rr(c, 80, 90, 120, 108, 28); c.fill();
    c.fillStyle = BLUE; c.font = disp(600, 54); c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("Aa", 140, 147);
    c.fillStyle = SUN; c.beginPath(); c.arc(186, 104, 13, 0, 7); c.fill();
    c.textAlign = "left"; c.fillStyle = "#fff"; c.font = disp(600, 64); c.fillText("Word Up", 228, 146);

    const name = d.nickname ? `ความคืบหน้าของ ${d.nickname}` : "ความคืบหน้าของฉัน";
    c.fillStyle = "rgba(255,255,255,.82)"; c.font = text(500, 40); c.fillText(name, 80, 300);
    if (d.supporter) {   // supporter badge, top right
      c.font = text(600, 32); const bw = c.measureText("💛 ผู้สนับสนุน").width + 48;
      c.fillStyle = SUN; rr(c, W - 80 - bw, 112, bw, 64, 32); c.fill();
      c.fillStyle = INK; c.textAlign = "center"; c.fillText("💛 ผู้สนับสนุน", W - 80 - bw / 2, 145); c.textAlign = "left";
    }
    c.fillStyle = "#fff"; c.font = disp(600, 76);
    const head = d.streak > 0 ? `เรียนติดกัน ${d.streak} วัน 🔥` : "เริ่มต้นการเรียนแล้ว ✨";
    c.fillText(head, 80, 400);

    // three stat tiles
    const tiles = [["🔥", d.streak, "วันติดกัน"], ["⭐", d.xp, "XP สะสม"], ["🏆", `${d.mastered}/${d.total}`, "คำที่จำแม่น"]];
    const tw = 290, gap = 35, ty = 500, th = 300;
    tiles.forEach(([ic, v, l], i) => {
      const x = 80 + i * (tw + gap);
      c.fillStyle = "rgba(39,71,214,.12)"; rr(c, x, ty + 10, tw, th, 40); c.fill();
      c.fillStyle = "#fff"; rr(c, x, ty, tw, th, 40); c.fill();
      c.textAlign = "center"; c.font = text(400, 60); c.fillText(ic, x + tw / 2, ty + 75);
      c.fillStyle = INK; c.font = disp(600, String(v).length > 5 ? 62 : 80); c.fillText(String(v), x + tw / 2, ty + 175);
      c.fillStyle = MUTE; c.font = text(500, 34); c.fillText(l, x + tw / 2, ty + 245);
    });

    // mastery bar
    const lessons = d.totalLessons ? d.lessonsDone / d.totalLessons : null;
    const p = lessons != null ? lessons : (d.total ? d.mastered / d.total : 0), by = 900;
    c.textAlign = "left"; c.fillStyle = INK; c.font = disp(500, 42);
    c.fillText(lessons != null ? `ผ่านแล้ว ${d.lessonsDone} จาก ${d.totalLessons} บท` : "ความก้าวหน้า", 80, by);
    c.textAlign = "right"; c.fillStyle = BLUE; c.fillText(`${Math.round(p * 100)}%`, 1000, by);
    c.fillStyle = "#e3e7f3"; rr(c, 80, by + 40, 920, 34, 17); c.fill();
    if (p > 0) { c.fillStyle = SUN; rr(c, 80, by + 40, Math.max(34, 920 * p), 34, 17); c.fill(); }

    // footer
    c.textAlign = "center"; c.fillStyle = MUTE; c.font = text(500, 36); c.fillText(d.date, W / 2, 1140);
    c.fillStyle = BLUE; rr(c, 190, 1190, 700, 92, 46); c.fill();
    c.fillStyle = "#fff"; c.font = disp(500, 38); c.fillText("ฝึกคำศัพท์อังกฤษกับ Word Up", W / 2, 1238);

    if (d.frame) {   // supporter frame: sunny border with sparkles in the corners
      c.strokeStyle = SUN; c.lineWidth = 22; rr(c, 11, 11, W - 22, H - 22, 48); c.stroke();
      c.strokeStyle = "#fff"; c.lineWidth = 4; rr(c, 30, 30, W - 60, H - 60, 36); c.stroke();
      c.font = text(400, 54); c.textAlign = "center";
      [[60, 66], [W - 60, 66], [60, H - 48], [W - 60, H - 48]].forEach(([x, y]) => c.fillText("✨", x, y));
    }
  }

  async function share(d) {
    const cv = document.createElement("canvas");
    await draw(cv, d);
    const blob = await new Promise(r => cv.toBlob(r, "image/png"));
    const fname = `word-up-${window.Core ? Core.dkey() : new Date().toISOString().slice(0, 10)}.png`;
    if (blob && window.File && navigator.canShare) {
      const file = new File([blob], fname, { type: "image/png" });
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: "Word Up" }); return "shared"; }
        catch (e) { if (e && e.name === "AbortError") return "cancelled"; }
      }
    }
    const a = document.createElement("a");
    a.href = blob ? URL.createObjectURL(blob) : cv.toDataURL("image/png");
    a.download = fname; document.body.appendChild(a); a.click(); a.remove();
    if (blob) setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return "downloaded";
  }

  window.Share = { draw, share };
})();
