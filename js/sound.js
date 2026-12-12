// צלילים קצרים שנוצרים בקוד (בלי קבצי שמע)
(function (global) {
  'use strict';
  let ctx = null;
  function ac() {
    if (!ctx) { const C = global.AudioContext || global.webkitAudioContext; if (!C) return null; ctx = new C(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, vol, delay) {
    const a = ac(); if (!a) return;
    const t = a.currentTime + (delay || 0);
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function knock(freq, vol) {
    const a = ac(); if (!a) return;
    const len = Math.floor(a.sampleRate * 0.06);
    const buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2; g.gain.value = vol;
    src.connect(f).connect(g).connect(a.destination); src.start();
  }
  const on = () => !global.Settings || global.Settings.get().sound !== false;
  global.Sound = {
    move() { if (on()) knock(1400, 1.6); },
    capture() { if (on()) { knock(900, 2.2); knock(1800, 0.8); } },
    check() { if (on()) { tone(880, 0.12, 'triangle', 0.12); tone(1175, 0.16, 'triangle', 0.1, 0.09); } },
    good() { if (on()) [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.1, i * 0.08)); },
    bad() { if (on()) { tone(220, 0.18, 'square', 0.05); tone(180, 0.22, 'square', 0.05, 0.1); } },
    forMove(m, game) { if (game && game.inCheck()) this.check(); else if (m && m.captured) this.capture(); else this.move(); },
  };
})(window);
