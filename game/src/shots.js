/* shots.js — deterministic ?shot= staging for the four screenshots.
   Each shot stages one exact, reproducible state from a fixed seed.
   The staged scene is frozen (no simulation) so the capture is stable. */
'use strict';

function stageShot(name, seed) {
  const s = seed || 1;
  loadBest();
  G.best = Math.max(G.best, 48250);
  if (name === 'start') {
    resetRun(s);
    G.best = 48250;
    G.state = 'title';
    G.frozen = true;
    G.staged = 'start';
    // A few drifting cells and a mine behind the title for depth.
    spawnPickup('star-cell', 980, 180);
    spawnPickup('star-cell', 1030, 240);
    const m = spawnEnemy('mine-drone', 1080, 320, { burstT: 99 });
    m.blink = 1;
    spawnEnemy('shard-fang', 120, 300, {});
    return;
  }
  if (name === 'play') {
    resetRun(s);
    G.state = 'playing';
    G.wave = 4;
    G.score = 12840;
    G.best = 48250;
    G.lives = 3;
    G.hull = 3;
    G.cells = 9;
    G.combo = 6;
    G.comboChain = 15;
    G.weaponLevel = 2;
    G.dashCd = 0.3;
    G.player.x = 640; G.player.y = 520;
    G.player.angle = -Math.PI / 2;
    // Four enemy types mid-action, staged by hand (deterministic).
    const mine = spawnEnemy('mine-drone', 700, 330, { burstT: 99 });
    mine.blink = 1;
    spawnEnemy('mine-drone', 880, 260, { burstT: 99 });
    spawnEnemy('shard-fang', 480, 300, { state: 'aim', stateT: 0.4 });
    spawnEnemy('shard-fang', 980, 430, { state: 'dart', vx: -260, vy: 120 });
    const serp = spawnEnemy('coil-serpent', 300, 220, {});
    serp.segments = [
      { x: 300, y: 220 }, { x: 308, y: 242 }, { x: 300, y: 264 },
      { x: 292, y: 286 }, { x: 300, y: 308 },
    ];
    const maw = spawnEnemy('magnet-maw', 1060, 180, { state: 'pull', stateT: 1.2, pull: 1 });
    // Cells mid-flight and a graze in progress.
    spawnPickup('star-cell', 560, 420);
    spawnPickup('star-cell', 760, 460);
    spawnPickup('star-cell', 840, 380);
    spawnPickup('hull-plate', 420, 480);
    G.bullets.push({ x: 640, y: 470, vx: 0, vy: -760, r: 4, dmg: 1, pierce: false, color: '#ffd94a', t: 0 });
    G.bullets.push({ x: 620, y: 480, vx: -160, vy: -740, r: 4, dmg: 1, pierce: false, color: '#ffd94a', t: 0 });
    G.bullets.push({ x: 660, y: 480, vx: 160, vy: -740, r: 4, dmg: 1, pierce: false, color: '#ffd94a', t: 0 });
    G.grazeFlash = 0.7;
    G.floaters.push({ x: 700, y: 395, text: 'GRAZE +50', color: '#5effc7', t: 0.1, life: 1.4, big: true });
    G.floaters.push({ x: 380, y: 345, text: '+200 SHARD-FANG', color: '#ffd94a', t: 0.2, life: 0.9, big: false });
    G.stats.kills = 23; G.stats.grazes = 7; G.stats.shots = 410;
    G.frozen = true;
    G.staged = 'play';
    return;
  }
  if (name === 'boss') {
    resetRun(s);
    G.state = 'playing';
    G.wave = 5;
    G.score = 21480;
    G.best = 48250;
    G.lives = 3;
    G.hull = 2;
    G.cells = 31;
    G.combo = 4;
    G.comboChain = 9;
    G.weaponLevel = 3;
    G.dashCd = 0;
    G.player.x = 640; G.player.y = 560;
    G.player.angle = -Math.PI / 2;
    const b = spawnEnemy('gristle', 640, 350, {});
    b.hp = 150; b.maxHp = 220;
    b.bossT = 3.1;
    G.boss = b;
    G.bossPhase = 2;
    G.bossAttackT = 1.4;
    // Mine fan pattern below the boss; name tags aged out so the five
    // labels do not run together.
    for (let i = -2; i <= 2; i++) {
      const m = spawnEnemy('mine-drone', 640 + i * 90, 470, { burstT: 99 });
      m.blink = i % 2 === 0 ? 1 : 0.3;
      m.t = 2.0;
    }
    spawnEnemy('coil-serpent', 360, 460, {});
    spawnEnemy('shard-fang', 920, 450, { state: 'aim', stateT: 0.4 });
    spawnPickup('star-cell', 520, 520);
    spawnPickup('star-cell', 760, 530);
    G.banners.push({ text: 'BOSS — GRISTLE', sub: 'DREADNOUGHT OF THE SHATTERED BELT', color: '#ff4d5e', t: 0.3, life: 2.4 });
    G.stats.kills = 41; G.stats.grazes = 11; G.stats.shots = 690;
    G.frozen = true;
    G.staged = 'boss';
    return;
  }
  if (name === 'end') {
    resetRun(s);
    G.state = 'gameover';
    G.wave = 7;
    G.wavesCleared = 6;
    G.score = 38620;
    G.best = 48250;
    G.lives = 0;
    G.hull = 0;
    G.cells = 47;
    G.combo = 1;
    G.deathCause = 'CRUSHED BY GRISTLE';
    G.player.alive = false;
    G.stats.kills = 58; G.stats.grazes = 14; G.stats.shots = 940;
    // Wreckage of the final fight, frozen behind the panel.
    const b = spawnEnemy('gristle', 900, 200, {});
    b.hp = 40; b.maxHp = 220;
    spawnEnemy('mine-drone', 300, 300, { burstT: 99 });
    spawnEnemy('coil-serpent', 1060, 420, {});
    burst(640, 560, '#ff8a5e', 24, 200);
    for (const pt of G.particles) pt.t = 0.25;
    G.frozen = true;
    G.staged = 'end';
    return;
  }
  // Unknown shot: fall back to the title.
  resetRun(s);
  G.state = 'title';
  G.frozen = true;
  G.staged = 'start';
}
