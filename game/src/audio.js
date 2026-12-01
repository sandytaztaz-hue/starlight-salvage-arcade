/* audio.js — WebAudio synth SFX + music loop. No audio files.
   8 effects: shoot, graze, pickup, explosion, hull hit, wave clear,
   boss alarm, game over. Plus one low synth pulse loop. */
'use strict';

const AudioSys = {
  ctx: null,
  master: null,
  musicGain: null,
  musicTimer: null,
  muted: false,
  musicOn: false,
  step: 0,

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.16;
      this.musicGain.connect(this.master);
    } catch (e) { this.ctx = null; }
  },

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.02);
  },

  tone(freq, dur, type, vol, slideTo, delay) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  },

  noise(dur, vol, freq, delay) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = freq || 1200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol || 0.4, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0);
  },

  shoot()   { this.tone(880, 0.09, 'square', 0.12, 320); },
  graze()   { this.tone(1560, 0.12, 'sine', 0.22, 2340); },
  pickup()  { this.tone(660, 0.08, 'sine', 0.25, 990); this.tone(1320, 0.1, 'sine', 0.18, 1760, 0.05); },
  explosion() { this.noise(0.45, 0.5, 900); this.tone(160, 0.4, 'sawtooth', 0.3, 40); },
  hullHit() { this.noise(0.25, 0.45, 500); this.tone(220, 0.3, 'sawtooth', 0.35, 55); },
  waveClear() {
    const notes = [523, 659, 784, 1046];
    for (let i = 0; i < notes.length; i++) this.tone(notes[i], 0.22, 'triangle', 0.25, 0, i * 0.09);
  },
  bossAlarm() {
    for (let i = 0; i < 3; i++) {
      this.tone(196, 0.28, 'sawtooth', 0.3, 185, i * 0.34);
      this.tone(147, 0.28, 'sawtooth', 0.3, 138, i * 0.34 + 0.17);
    }
  },
  gameOver() {
    const notes = [392, 311, 262, 196];
    for (let i = 0; i < notes.length; i++) this.tone(notes[i], 0.5, 'triangle', 0.28, 0, i * 0.22);
  },

  /* Low synth pulse loop: a two-note bass pulse with a slow filter swell. */
  startMusic() {
    this.ensure();
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.step = 0;
    const bass = [55, 55, 65.4, 49];
    const tick = () => {
      if (!this.musicOn) return;
      const n = bass[this.step % bass.length];
      if (this.ctx && !this.muted) {
        const t0 = this.ctx.currentTime;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(n, t0);
        o.frequency.linearRampToValueAtTime(n * 1.5, t0 + 0.42);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.9, t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.46);
        o.connect(g); g.connect(this.musicGain);
        o.start(t0); o.stop(t0 + 0.5);
        if (this.step % 8 === 4) {
          const o2 = this.ctx.createOscillator();
          const g2 = this.ctx.createGain();
          o2.type = 'sine'; o2.frequency.value = n * 4;
          g2.gain.setValueAtTime(0.0001, t0);
          g2.gain.exponentialRampToValueAtTime(0.25, t0 + 0.05);
          g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
          o2.connect(g2); g2.connect(this.musicGain);
          o2.start(t0); o2.stop(t0 + 0.65);
        }
      }
      this.step++;
      this.musicTimer = setTimeout(tick, 240);
    };
    tick();
  },

  stopMusic() {
    this.musicOn = false;
    if (this.musicTimer) { clearTimeout(this.musicTimer); this.musicTimer = null; }
  },
};
