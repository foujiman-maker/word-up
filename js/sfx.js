/* Word Up — sound effects made with the Web Audio API (no audio files, works offline). */
(function () {
  let ctx = null;
  const audio = () => {
    if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };
  // one soft note: frequency (Hz), start offset (s), length (s), waveform, peak volume
  function note(c, freq, at, len, type = "sine", vol = 0.12) {
    const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + len + 0.02);
  }
  const SOUNDS = {
    correct: c => { note(c, 660, 0, 0.12); note(c, 990, 0.09, 0.16); },
    wrong: c => { note(c, 220, 0, 0.18, "triangle", 0.13); },
    flip: c => { note(c, 1400, 0, 0.04, "triangle", 0.05); },
    goal: c => { note(c, 523, 0, 0.14); note(c, 659, 0.12, 0.14); note(c, 784, 0.24, 0.14); note(c, 1047, 0.36, 0.3, "sine", 0.14); }
  };
  window.Sfx = {
    enabled: true,
    play(name) {
      if (!this.enabled || !SOUNDS[name]) return;
      try { const c = audio(); if (c) SOUNDS[name](c); } catch (e) { /* audio unavailable */ }
    }
  };
})();
