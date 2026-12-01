/* main.js — game loop, states, scoring, restart.
   Boots from ?shot= / ?seed= when present; otherwise the title screen. */
'use strict';

const Main = {
  canvas: null,
  last: 0,
  raf: 0,

  boot() {
    loadBest();
    this.canvas = document.getElementById('game');
    this.canvas.width = CFG.W;
    this.canvas.height = CFG.H;
    Render.init(this.canvas);
    Input.init(this.canvas);
    const q = new URLSearchParams(window.location.search);
    const shot = q.get('shot');
    const seed = parseInt(q.get('seed') || '1', 10) || 1;
    if (shot) {
      stageShot(shot, seed);
    } else {
      G.state = 'title';
      // A little life behind the title: drifting cells and one mine.
      resetRun(20261201);
      G.state = 'title';
      spawnPickup('star-cell', 980, 180);
      spawnEnemy('mine-drone', 1080, 320, { burstT: 99 });
    }
    document.getElementById('mute-btn').addEventListener('click', () => {
      AudioSys.ensure();
      AudioSys.setMuted(!AudioSys.muted);
      document.getElementById('mute-btn').textContent = AudioSys.muted ? 'SOUND: OFF [M]' : 'SOUND: ON [M]';
    });
    this.last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.tick(dt);
      Render.frame();
      Input.clearPressed();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  },

  tick(dt) {
    // Global keys, answered in the same frame they are pressed.
    if (Input.hit('KeyM')) {
      AudioSys.ensure();
      AudioSys.setMuted(!AudioSys.muted);
      const b = document.getElementById('mute-btn');
      if (b) b.textContent = AudioSys.muted ? 'SOUND: OFF [M]' : 'SOUND: ON [M]';
    }
    if (Input.hit('KeyR')) {
      // Instant restart from game over, pause, or mid-run.
      if (G.state === 'gameover' || G.state === 'paused' || G.state === 'playing' || G.state === 'waveclear' || G.state === 'bosswarning') {
        resetRun(20261201 + Math.floor(Math.random() * 100000));
        startWave(1);
        AudioSys.ensure();
        AudioSys.startMusic();
        return;
      }
    }
    if (G.state === 'title') {
      if (Input.hit('Enter') || Input.hit('Space') || Input.mouse.down) {
        resetRun(20261201 + Math.floor(Math.random() * 100000));
        startWave(1);
        AudioSys.ensure();
        AudioSys.startMusic();
      }
      return;
    }
    if (G.state === 'playing') {
      if (Input.hit('KeyP') || Input.hit('Escape')) {
        G.prevState = 'playing';
        G.state = 'paused';
        return;
      }
      update(dt);
      return;
    }
    if (G.state === 'paused') {
      if (Input.hit('KeyP') || Input.hit('Escape') || Input.hit('Enter')) {
        G.state = 'playing';
      }
      return;
    }
    if (G.state === 'waveclear' || G.state === 'bosswarning') {
      update(dt);
      return;
    }
    if (G.state === 'gameover') {
      if (Input.hit('Enter')) {
        resetRun(20261201);
        G.state = 'title';
      }
      return;
    }
  },
};

window.addEventListener('DOMContentLoaded', () => Main.boot());
