/* world.js — entities, waves, spawning, collisions, combo, boss phases.
   Owns the whole simulation; main.js owns the state machine around it. */
'use strict';

/* Death causes, named exactly as shown on the game-over screen. */
const DEATH_CAUSES = {
  'mine-drone': 'MINED BY MINE-DRONE',
  'shard-fang': 'RAMMED BY SHARD-FANG',
  'coil-serpent': 'COILED BY COIL-SERPENT',
  'rust-mite': 'STRIPPED BY RUST-MITES',
  'magnet-maw': 'CRUSHED BY MAGNET-MAW',
  'gristle': 'CRUSHED BY GRISTLE',
  'mine-burst': 'CAUGHT IN A MINE BURST',
};

const G = {
  state: 'title',       // title | playing | waveclear | bosswarning | paused | gameover
  prevState: 'title',
  score: 0,
  best: 0,
  lives: CFG.LIVES,
  hull: CFG.HULL_MAX,
  wave: 1,
  wavesCleared: 0,
  cells: 0,
  cellsGoal: CFG.CELLS_PER_WAVE,
  combo: 1,
  comboChain: 0,
  grazeFlash: 0,
  weaponLevel: 1,
  overchargeT: 0,
  magnetT: 0,
  slowT: 0,
  dashCd: 0,
  dashT: 0,
  fireT: 0,
  time: 0,
  waveT: 0,             // timer inside waveclear / bosswarning
  shake: 0,
  flash: 0,
  deathCause: '',
  frozen: false,        // staged screenshot: render only, no simulation
  staged: null,
  rng: mulberry32(20261201),
  player: { x: 640, y: 560, vx: 0, vy: 0, angle: -Math.PI / 2, r: CFG.PLAYER_R, invulnT: 0, alive: true, thrust: 0 },
  bullets: [],
  enemies: [],
  pickups: [],
  particles: [],
  floaters: [],         // floating score text
  banners: [],          // on-screen announcements with a lifetime
  spawnQueue: [],
  spawnT: 0,
  boss: null,
  bossPhase: 0,
  bossT: 0,
  bossAttackT: 0,
  stats: { kills: 0, grazes: 0, shots: 0 },
  bestLoaded: false,
};

function loadBest() {
  if (G.bestLoaded) return;
  G.bestLoaded = true;
  try {
    const v = window.localStorage && window.localStorage.getItem('starlight-salvage-best');
    if (v) G.best = parseInt(v, 10) || 0;
  } catch (e) { /* storage unavailable: best stays in memory only */ }
}
function saveBest() {
  try {
    if (window.localStorage) window.localStorage.setItem('starlight-salvage-best', String(G.best));
  } catch (e) { /* ignore */ }
}

function resetRun(seed) {
  G.score = 0; G.lives = CFG.LIVES; G.hull = CFG.HULL_MAX;
  G.wave = 1; G.wavesCleared = 0; G.cells = 0; G.cellsGoal = CFG.CELLS_PER_WAVE;
  G.combo = 1; G.comboChain = 0; G.grazeFlash = 0;
  G.weaponLevel = 1; G.overchargeT = 0; G.magnetT = 0; G.slowT = 0;
  G.dashCd = 0; G.dashT = 0; G.fireT = 0; G.time = 0;
  G.shake = 0; G.flash = 0; G.deathCause = '';
  G.bullets = []; G.enemies = []; G.pickups = []; G.particles = [];
  G.floaters = []; G.banners = []; G.spawnQueue = []; G.boss = null;
  G.bossPhase = 0; G.bossT = 0; G.bossAttackT = 0;
  G.stats = { kills: 0, grazes: 0, shots: 0 };
  G.rng = mulberry32(seed || 20261201);
  G.player.x = 640; G.player.y = 560; G.player.vx = 0; G.player.vy = 0;
  G.player.angle = -Math.PI / 2; G.player.invulnT = 0; G.player.alive = true;
  G.frozen = false; G.staged = null;
}

function addFloater(x, y, text, color, big) {
  G.floaters.push({ x, y, text, color: color || '#eaf6ff', t: 0, life: big ? 1.4 : 0.9, big: !!big });
}
function addBanner(text, sub, color, life) {
  G.banners.push({ text, sub: sub || '', color: color || '#eaf6ff', t: 0, life: life || 2.2 });
}
function addScore(n, x, y, label) {
  const gained = Math.round(n * G.combo);
  G.score += gained;
  if (x !== undefined) addFloater(x, y, '+' + fmt(gained) + (label ? ' ' + label : ''), '#ffd94a');
  return gained;
}
function addCombo(step) {
  G.comboChain += step;
  const next = Math.min(CFG.COMBO_MAX, 1 + Math.floor(G.comboChain / 3));
  if (next > G.combo) { G.combo = next; addFloater(G.player.x, G.player.y - 34, 'COMBO x' + G.combo, '#5effc7', true); }
}
function resetCombo() { G.combo = 1; G.comboChain = 0; }

/* ---------------- spawning ---------------- */

function spawnEnemy(type, x, y, opts) {
  const st = ENEMIES[type];
  const s = waveSpeedScale(G.wave);
  const e = {
    type, x, y, r: st.r, hp: st.hp, score: st.score,
    vx: 0, vy: st.speed * s * 0.4, t: 0, seed: G.rng(),
    angle: 0, blink: 0, grazed: false, dead: false,
    segments: [], pull: 0, burstT: type === 'mine-drone' ? 5 + G.rng() * 3 : 0,
    state: 'enter', stateT: 0, tx: 0, ty: 0,
  };
  if (opts) Object.assign(e, opts);
  if (type === 'coil-serpent') {
    for (let i = 0; i < 5; i++) e.segments.push({ x, y: y - i * 22 });
  }
  if (type === 'rust-mite') {
    e.mites = [];
    const n = 6 + Math.floor(G.rng() * 5);
    for (let i = 0; i < n; i++) e.mites.push({ x: x + (G.rng() - 0.5) * 60, y: y + (G.rng() - 0.5) * 40, vx: 0, vy: 0 });
  }
  G.enemies.push(e);
  return e;
}

function spawnPickup(type, x, y) {
  G.pickups.push({ type, x, y, vx: (G.rng() - 0.5) * 30, vy: 46, t: G.rng() * 6, r: 13 });
}

function dropPickup(x, y) {
  const roll = G.rng();
  if (roll < 0.42) spawnPickup('star-cell', x, y);
  else if (roll < 0.55) spawnPickup('hull-plate', x, y);
  else if (roll < 0.68) spawnPickup('overcharge', x, y);
  else if (roll < 0.82) spawnPickup('magnet', x, y);
  else if (roll < 0.94) spawnPickup('time-shard', x, y);
}

function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = G.rng() * Math.PI * 2;
    const sp = speed * (0.3 + G.rng() * 0.9);
    G.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      t: 0, life: 0.5 + G.rng() * 0.7, r: 2 + G.rng() * 4, color,
    });
  }
}

function startWave(n) {
  G.wave = n;
  G.waveT = 0;
  G.spawnQueue = [];
  G.spawnT = 0;
  if (CFG.BOSS_WAVES.includes(n)) {
    G.state = 'bosswarning';
    G.waveT = 0;
    AudioSys.bossAlarm();
    addBanner('WARNING', 'DREADNOUGHT GRISTLE APPROACHES — WAVE ' + n, '#ff4d5e', 2.6);
    return;
  }
  G.state = 'playing';
  const comp = waveComp(n);
  for (const c of comp) for (let i = 0; i < c.count; i++) G.spawnQueue.push(c.type);
  // Shuffle the queue deterministically so types interleave.
  for (let i = G.spawnQueue.length - 1; i > 0; i--) {
    const j = Math.floor(G.rng() * (i + 1));
    const tmp = G.spawnQueue[i]; G.spawnQueue[i] = G.spawnQueue[j]; G.spawnQueue[j] = tmp;
  }
  addBanner('WAVE ' + n + ' / ' + CFG.WAVES, 'SALVAGE ' + CFG.CELLS_PER_WAVE + ' CELLS — THE BELT WAKES', '#7fe3ff', 2.0);
}

function spawnBoss() {
  const b = spawnEnemy('gristle', CFG.W / 2, -90, { vy: 40 });
  b.hp = ENEMIES.gristle.hp + (G.wave === 10 ? 120 : 0);
  b.maxHp = b.hp;
  G.boss = b;
  G.bossPhase = 1;
  G.bossT = 0;
  G.bossAttackT = 2.5;
  G.state = 'playing';
  addBanner('BOSS — GRISTLE', 'DREADNOUGHT OF THE SHATTERED BELT', '#ff4d5e', 2.4);
  // Wave 10 is a double boss run: a second Gristle joins late.
  if (G.wave === 10) G.spawnQueue.push('gristle-late');
}

/* ---------------- combat ---------------- */

function fireWeapon() {
  const p = G.player;
  const w = WEAPONS[G.weaponLevel];
  const base = Math.atan2(Input.mouse.y - p.y, Input.mouse.x - p.x);
  p.angle = base;
  for (let i = 0; i < w.shots; i++) {
    const off = w.shots === 1 ? 0 : (i - (w.shots - 1) / 2) * w.spread;
    const a = base + off;
    G.bullets.push({
      x: p.x + Math.cos(a) * 22, y: p.y + Math.sin(a) * 22,
      vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed,
      r: w.dmg >= 3 ? 6 : 4, dmg: w.dmg, pierce: !!w.pierce, color: w.color, t: 0,
    });
  }
  G.stats.shots++;
  AudioSys.shoot();
}

function damagePlayer(causeType, fromX, fromY) {
  const p = G.player;
  if (p.invulnT > 0 || G.dashT > 0 || !p.alive) return;
  G.hull -= 1;
  G.flash = 0.5;
  G.shake = 14;
  resetCombo();
  burst(p.x, p.y, '#ff4d5e', 18, 260);
  AudioSys.hullHit();
  if (G.hull <= 0) {
    G.lives -= 1;
    burst(p.x, p.y, '#ffd94a', 40, 380);
    AudioSys.explosion();
    if (G.lives <= 0) {
      p.alive = false;
      gameOver(DEATH_CAUSES[causeType] || 'LOST TO THE BELT');
    } else {
      G.hull = CFG.HULL_MAX;
      p.invulnT = 2.0;
      p.x = 640; p.y = 600; p.vx = 0; p.vy = 0;
      addBanner('HULL LOST', 'FIREFLY REBUILT — ' + G.lives + (G.lives === 1 ? ' LIFE' : ' LIVES') + ' LEFT', '#ff8a5e', 1.8);
    }
  } else {
    p.invulnT = 1.2;
    addFloater(p.x, p.y - 30, 'HULL ' + G.hull + '/' + CFG.HULL_MAX, '#ff4d5e', true);
  }
}

function killEnemy(e, byBullet) {
  if (e.dead) return;
  e.dead = true;
  G.stats.kills++;
  burst(e.x, e.y, ENEMIES[e.type].color, e.type === 'gristle' ? 70 : 22, e.type === 'gristle' ? 420 : 260);
  G.flash = Math.max(G.flash, e.type === 'gristle' ? 0.7 : 0.25);
  G.shake = Math.max(G.shake, e.type === 'gristle' ? 18 : 6);
  addScore(e.score, e.x, e.y, ENEMIES[e.type].label);
  if (e.type === 'gristle') {
    G.boss = null;
    AudioSys.explosion();
    // Wave 10 is a double boss run: only clear when no Gristle remains
    // alive or queued. Otherwise the second Dreadnought still comes.
    const another = G.enemies.some((o) => !o.dead && o.type === 'gristle');
    const queued = G.spawnQueue.includes('gristle-late');
    if (!another && !queued) waveCleared(true);
    else addBanner('GRISTLE DOWN', queued ? 'ANOTHER DREADNOUGHT INBOUND' : 'ONE GRISTLE REMAINS', '#5effc7', 2.0);
    return;
  }
  AudioSys.explosion();
  dropPickup(e.x, e.y);
  if (byBullet && G.rng() < 0.25) spawnPickup('star-cell', e.x + (G.rng() - 0.5) * 30, e.y);
}

function gameOver(cause) {
  G.state = 'gameover';
  G.deathCause = cause;
  if (G.score > G.best) { G.best = G.score; saveBest(); }
  AudioSys.gameOver();
  AudioSys.stopMusic();
}

function waveCleared(bossKill) {
  if (G.state !== 'playing') return;
  G.wavesCleared = Math.max(G.wavesCleared, G.wave);
  const bonus = 500 + 100 * G.wave + (bossKill ? 2500 : 0);
  G.score += bonus;
  G.state = 'waveclear';
  G.waveT = 0;
  AudioSys.waveClear();
  addBanner('WAVE CLEAR', 'BONUS +' + fmt(bonus) + ' — CELLS ' + G.cells + ' — COMBO x' + G.combo, '#5effc7', 2.6);
}

/* ---------------- update ---------------- */

function updatePlayer(dt) {
  const p = G.player;
  if (!p.alive) return;
  const mx = Input.moveX(), my = Input.moveY();
  const len = Math.hypot(mx, my) || 1;
  let sp = CFG.PLAYER_SPEED;
  if (G.dashT > 0) sp = CFG.DASH_SPEED;
  p.vx = lerp(p.vx, (mx / len) * sp, 1 - Math.pow(0.0001, dt));
  p.vy = lerp(p.vy, (my / len) * sp, 1 - Math.pow(0.0001, dt));
  p.x = clamp(p.x + p.vx * dt, 24, CFG.W - 24);
  p.y = clamp(p.y + p.vy * dt, 24, CFG.H - 24);
  p.angle = Math.atan2(Input.mouse.y - p.y, Input.mouse.x - p.x);
  if (p.invulnT > 0) p.invulnT -= dt;
  if (G.dashCd > 0) G.dashCd -= dt;
  if (G.dashT > 0) {
    G.dashT -= dt;
    G.particles.push({ x: p.x, y: p.y, vx: -p.vx * 0.2, vy: -p.vy * 0.2, t: 0, life: 0.35, r: 5, color: '#7fe3ff' });
  }
  // Engine trail.
  p.thrust += dt;
  if (p.thrust > 0.03) {
    p.thrust = 0;
    const bx = p.x - Math.cos(p.angle) * 20, by = p.y - Math.sin(p.angle) * 20;
    G.particles.push({ x: bx, y: by, vx: -Math.cos(p.angle) * 60 + (G.rng() - 0.5) * 30, vy: -Math.sin(p.angle) * 60 + (G.rng() - 0.5) * 30, t: 0, life: 0.4, r: 3 + G.rng() * 3, color: G.rng() < 0.5 ? '#ff8a5e' : '#ffd94a' });
  }
  // Firing.
  G.fireT -= dt;
  if (Input.firing() && G.fireT <= 0) { fireWeapon(); G.fireT = CFG.FIRE_RATE; }
  // Dash.
  if (Input.hit('ShiftLeft') || Input.hit('ShiftRight')) {
    if (G.dashCd <= 0) {
      G.dashT = CFG.DASH_TIME; G.dashCd = CFG.DASH_CD;
      const a = Math.atan2(my, mx);
      if (mx !== 0 || my !== 0) { p.vx = Math.cos(a) * CFG.DASH_SPEED; p.vy = Math.sin(a) * CFG.DASH_SPEED; }
      AudioSys.tone(520, 0.12, 'sine', 0.15, 1040);
    }
  }
}

function updateEnemies(dt) {
  const p = G.player;
  const slow = G.slowT > 0 ? CFG.SLOW_FACTOR : 1;
  for (const e of G.enemies) {
    if (e.dead) continue;
    e.t += dt;
    const ddx = p.x - e.x, ddy = p.y - e.y;
    const dp = Math.hypot(ddx, ddy) || 1;
    switch (e.type) {
      case 'mine-drone': {
        e.vy = 46 * waveSpeedScale(G.wave) * slow;
        e.y += e.vy * dt;
        e.x += Math.sin(e.t * 1.4 + e.seed * 6) * 22 * dt;
        e.blink = (Math.sin(e.t * 6) + 1) / 2;
        e.burstT -= dt;
        if ((dp < 90 || e.burstT <= 0) && e.y > 40) {
          // Burst: damages the player if close, otherwise just pops.
          if (dp < 110 && p.alive) damagePlayer('mine-burst', e.x, e.y);
          burst(e.x, e.y, '#ff4d5e', 26, 300);
          AudioSys.explosion();
          e.dead = true;
          G.shake = Math.max(G.shake, 8);
        }
        break;
      }
      case 'shard-fang': {
        e.stateT -= dt;
        if (e.state === 'enter') {
          e.y += 130 * dt; e.x += Math.sin(e.t * 2) * 30 * dt;
          if (e.t > 0.9) { e.state = 'aim'; e.stateT = 0.5; }
        } else if (e.state === 'aim') {
          e.angle = Math.atan2(ddy, ddx);
          if (e.stateT <= 0) {
            e.state = 'dart';
            e.vx = Math.cos(e.angle) * 340 * waveSpeedScale(G.wave);
            e.vy = Math.sin(e.angle) * 340 * waveSpeedScale(G.wave);
            AudioSys.tone(300, 0.15, 'sawtooth', 0.12, 900);
          }
        } else {
          e.x += e.vx * dt * slow; e.y += e.vy * dt * slow;
        }
        break;
      }
      case 'coil-serpent': {
        e.x += Math.sin(e.t * 2.2 + e.seed * 6) * 90 * dt;
        e.y += 95 * waveSpeedScale(G.wave) * slow * dt;
        e.segments[0].x = e.x; e.segments[0].y = e.y;
        for (let i = 1; i < e.segments.length; i++) {
          const prev = e.segments[i - 1], s = e.segments[i];
          const dx = prev.x - s.x, dy = prev.y - s.y;
          const d = Math.hypot(dx, dy) || 1;
          const want = 22;
          s.x = prev.x - (dx / d) * want; s.y = prev.y - (dy / d) * want;
        }
        break;
      }
      case 'rust-mite': {
        for (const m of e.mites) {
          const fx = (p.x - m.x) / (dp + 40) * 60 + Math.sin(e.t * 3 + m.x * 0.05) * 40;
          const fy = (p.y - m.y) / (dp + 40) * 60 + 50;
          m.vx = lerp(m.vx, fx, dt * 2); m.vy = lerp(m.vy, fy, dt * 2);
          m.x += m.vx * dt * slow; m.y += m.vy * dt * slow;
        }
        e.x = e.mites.reduce((a, m) => a + m.x, 0) / e.mites.length;
        e.y = e.mites.reduce((a, m) => a + m.y, 0) / e.mites.length;
        break;
      }
      case 'magnet-maw': {
        e.y += 42 * waveSpeedScale(G.wave) * slow * dt;
        e.x += Math.sin(e.t * 0.8 + e.seed * 6) * 26 * dt;
        e.stateT -= dt;
        if (e.stateT <= 0) { e.state = e.state === 'pull' ? 'rest' : 'pull'; e.stateT = e.state === 'pull' ? 1.6 : 1.4; }
        if (e.state === 'pull' && p.alive && dp < 340) {
          p.x -= (ddx / dp) * 130 * dt; p.y -= (ddy / dp) * 130 * dt;
          e.pull = 1;
        } else e.pull = 0;
        break;
      }
      case 'gristle': {
        updateBoss(e, dt, slow);
        break;
      }
    }
    // Graze: near miss without contact, once per enemy.
    if (p.alive && !e.grazed && e.type !== 'gristle') {
      const gr = CFG.GRAZE_R + e.r;
      if (dp < gr && dp > e.r + p.r + 2) {
        e.grazed = true;
        G.stats.grazes++;
        G.grazeFlash = 0.7;
        addScore(50, e.x, e.y - 18, 'GRAZE');
        addCombo(1);
        AudioSys.graze();
        addFloater(e.x, e.y - 26, 'GRAZE +50', '#5effc7', true);
      }
    }
    // Ram contact.
    if (p.alive && e.type !== 'gristle' && dp < e.r + p.r - 2) {
      damagePlayer(e.type, e.x, e.y);
      if (e.type !== 'magnet-maw') { e.dead = true; burst(e.x, e.y, ENEMIES[e.type].color, 16, 220); }
    }
    if (e.type === 'gristle' && p.alive && dp < e.r * 0.8 + p.r) damagePlayer('gristle', e.x, e.y);
    if (e.y > CFG.H + 80 || e.x < -120 || e.x > CFG.W + 120) e.dead = true;
  }
  G.enemies = G.enemies.filter((e) => !e.dead);
}

function updateBoss(b, dt, slow) {
  const p = G.player;
  b.bossT = (b.bossT || 0) + dt;
  // Drift into the arena, then hover near the top third.
  if (b.y < 150) { b.y += 60 * dt; return; }
  b.x += Math.sin(b.bossT * 0.7) * 55 * dt;
  b.y = 150 + Math.sin(b.bossT * 0.4) * 26;
  const frac = 1 - b.hp / b.maxHp;
  const phase = frac < 0.33 ? 1 : frac < 0.66 ? 2 : 3;
  if (phase !== G.bossPhase) {
    G.bossPhase = phase;
    addBanner('GRISTLE — PHASE ' + phase,
      phase === 2 ? 'SERPENT SPAWN' : phase === 3 ? 'MAGNET SWEEP' : 'MINE FAN',
      '#ff4d5e', 1.8);
    AudioSys.bossAlarm();
  }
  b.bossAttackT = (b.bossAttackT || 0) - dt;
  if (b.bossAttackT <= 0) {
    b.bossAttackT = phase === 1 ? 2.6 : phase === 2 ? 3.2 : 2.2;
    if (phase === 1) {
      // Mine fan: 5 mine-drones fanning out below the boss.
      for (let i = -2; i <= 2; i++) spawnEnemy('mine-drone', b.x + i * 70, b.y + 60, { burstT: 4 + Math.abs(i) });
      AudioSys.tone(180, 0.3, 'sawtooth', 0.2, 90);
    } else if (phase === 2) {
      spawnEnemy('coil-serpent', b.x - 120, b.y + 40);
      spawnEnemy('coil-serpent', b.x + 120, b.y + 40);
    } else {
      // Magnet sweep: pull the player hard toward the boss briefly.
      if (p.alive) {
        const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1;
        p.x += (dx / d) * 190 * 0.5; p.y += (dy / d) * 190 * 0.5;
      }
      burst(b.x, b.y + 40, '#b78cff', 30, 320);
      AudioSys.hullHit();
    }
  }
}

function updateBullets(dt) {
  for (const b of G.bullets) {
    b.t += dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    for (const e of G.enemies) {
      if (e.dead) continue;
      if (e.type === 'rust-mite') {
        // Mites die one at a time.
        for (const m of e.mites) {
          if (dist2(b.x, b.y, m.x, m.y) < (b.r + 9) * (b.r + 9)) {
            m.dead = true;
            burst(m.x, m.y, '#c98f4e', 6, 140);
            addScore(50, m.x, m.y, '');
            if (!b.pierce) { b.dead = true; }
            break;
          }
        }
        e.mites = e.mites.filter((m) => !m.dead);
        if (e.mites.length === 0) { e.dead = true; G.stats.kills++; addScore(ENEMIES['rust-mite'].score, e.x, e.y, 'SWARM'); dropPickup(e.x, e.y); }
        if (b.dead) break;
        continue;
      }
      const rr = b.r + e.r;
      if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
        e.hp -= b.dmg;
        burst(b.x, b.y, '#ffd94a', 4, 120);
        if (e.hp <= 0) killEnemy(e, true);
        if (!b.pierce) { b.dead = true; break; }
      }
    }
    if (b.x < -30 || b.x > CFG.W + 30 || b.y < -30 || b.y > CFG.H + 30) b.dead = true;
  }
  G.bullets = G.bullets.filter((b) => !b.dead);
}

function updatePickups(dt) {
  const p = G.player;
  for (const pk of G.pickups) {
    pk.t += dt;
    pk.y += pk.vy * dt;
    pk.x += pk.vx * dt + Math.sin(pk.t * 2) * 12 * dt;
    if (G.magnetT > 0 && pk.type === 'star-cell' && p.alive) {
      const dx = p.x - pk.x, dy = p.y - pk.y, d = Math.hypot(dx, dy) || 1;
      pk.x += (dx / d) * 320 * dt; pk.y += (dy / d) * 320 * dt;
    }
    if (p.alive && dist2(pk.x, pk.y, p.x, p.y) < (pk.r + p.r + 6) * (pk.r + p.r + 6)) {
      pk.dead = true;
      applyPickup(pk.type);
    }
    if (pk.y > CFG.H + 30) pk.dead = true;
  }
  G.pickups = G.pickups.filter((pk) => !pk.dead);
}

function applyPickup(type) {
  const p = G.player;
  AudioSys.pickup();
  switch (type) {
    case 'star-cell': {
      // Cells pay for risk: worth more the closer they are to a mine.
      let near = 1;
      for (const e of G.enemies) {
        if (e.type === 'mine-drone') {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d < 180) near = Math.max(near, 3 - d / 90);
        }
      }
      const gained = addScore(Math.round(PICKUPS['star-cell'].score * near), p.x, p.y - 24, 'CELL');
      G.cells += 1;
      addCombo(1);
      burst(p.x, p.y, '#ffd94a', 8, 140);
      break;
    }
    case 'hull-plate':
      G.hull = Math.min(CFG.HULL_MAX, G.hull + 1);
      addFloater(p.x, p.y - 28, 'HULL +1', '#7fe3ff', true);
      break;
    case 'overcharge':
      G.weaponLevel = Math.min(3, G.weaponLevel + 1);
      G.overchargeT = CFG.OVERCHARGE_TIME;
      addFloater(p.x, p.y - 28, 'WEAPON ' + WEAPONS[G.weaponLevel].name + ' Lv' + G.weaponLevel, '#ff8a5e', true);
      break;
    case 'magnet':
      G.magnetT = CFG.MAGNET_TIME;
      addFloater(p.x, p.y - 28, 'MAGNET 10s', '#b78cff', true);
      break;
    case 'time-shard':
      G.slowT = CFG.SLOW_TIME;
      addFloater(p.x, p.y - 28, 'TIME SHARD — BELT SLOWS', '#5effc7', true);
      break;
  }
}

function updateParticles(dt) {
  for (const pt of G.particles) {
    pt.t += dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.vx *= (1 - dt * 2); pt.vy *= (1 - dt * 2);
  }
  G.particles = G.particles.filter((pt) => pt.t < pt.life);
  for (const f of G.floaters) { f.t += dt; f.y -= 34 * dt; }
  G.floaters = G.floaters.filter((f) => f.t < f.life);
  for (const b of G.banners) b.t += dt;
  G.banners = G.banners.filter((b) => b.t < b.life);
}

function update(dt) {
  if (G.frozen) return;
  G.time += dt;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 40);
  if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 1.8);
  if (G.grazeFlash > 0) G.grazeFlash -= dt;
  if (G.overchargeT > 0) { G.overchargeT -= dt; if (G.overchargeT <= 0) G.weaponLevel = Math.max(1, G.weaponLevel - 1); }
  if (G.magnetT > 0) G.magnetT -= dt;
  if (G.slowT > 0) G.slowT -= dt;

  if (G.state === 'playing') {
    // Spawn from the queue.
    if (G.spawnQueue.length > 0) {
      G.spawnT -= dt;
      if (G.spawnT <= 0) {
        G.spawnT = 0.55;
        const type = G.spawnQueue.shift();
        if (type === 'gristle-late') {
          const b2 = spawnEnemy('gristle', CFG.W / 2, -90, { vy: 40 });
          b2.hp = 120; b2.maxHp = 120;
          addBanner('SECOND GRISTLE', 'THE BELT SENDS ANOTHER', '#ff4d5e', 2.0);
        } else {
          const x = 60 + G.rng() * (CFG.W - 120);
          spawnEnemy(type, x, -30);
        }
      }
    } else if (G.enemies.length === 0 && !G.boss) {
      waveCleared(false);
    }
    updatePlayer(dt);
    updateEnemies(dt);
    updateBullets(dt);
    updatePickups(dt);
  } else if (G.state === 'waveclear') {
    G.waveT += dt;
    updateParticles(dt);
    if (G.waveT > 2.8) {
      if (G.wave >= CFG.WAVES) {
        // All 10 waves cleared: the run ends in triumph.
        G.state = 'gameover';
        G.deathCause = 'ALL 10 WAVES CLEARED — LEGEND OF THE BELT';
        if (G.score > G.best) { G.best = G.score; saveBest(); }
        AudioSys.waveClear();
      } else startWave(G.wave + 1);
    }
  } else if (G.state === 'bosswarning') {
    G.waveT += dt;
    updateParticles(dt);
    if (G.waveT > 2.6) spawnBoss();
  }
  if (G.state !== 'playing') updateParticles(dt);
  else updateParticles(dt);
}
