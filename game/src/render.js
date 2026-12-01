/* render.js — canvas rendering, lighting, parallax, HUD.
   3D HD gate: radial-gradient hull plating, soft shadows, specular rim
   light, volumetric headlamp cone, glowing engine trails, 4 parallax
   layers, 3 light layers. No emoji anywhere in the art. */
'use strict';

const Render = {
  canvas: null,
  ctx: null,
  stars: [],
  nebulae: [],
  wrecks: [],
  belt: [],

  init(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    // Deterministic backdrop so staged screenshots reproduce exactly.
    const rng = mulberry32(1337);
    this.stars = [];
    for (let i = 0; i < 220; i++) this.stars.push({ x: rng() * CFG.W, y: rng() * CFG.H, r: 0.4 + rng() * 1.6, tw: rng() * 6.28, layer: 1 + Math.floor(rng() * 3) });
    this.nebulae = [];
    const ncol = ['#1b2f5e', '#3d1e5e', '#0e3a4a', '#4a1e3a'];
    for (let i = 0; i < 7; i++) this.nebulae.push({ x: rng() * CFG.W, y: rng() * CFG.H, r: 180 + rng() * 260, c: ncol[i % ncol.length] });
    this.wrecks = [];
    for (let i = 0; i < 9; i++) this.wrecks.push({ x: rng() * CFG.W, y: 60 + rng() * 560, w: 60 + rng() * 140, h: 14 + rng() * 30, rot: (rng() - 0.5) * 0.9, lit: rng() });
    this.belt = [];
    for (let i = 0; i < 60; i++) this.belt.push({ x: rng() * CFG.W, y: rng() * CFG.H, r: 2 + rng() * 7, rot: rng() * 6.28, shade: 0.25 + rng() * 0.5 });
  },

  rr(x, y, w, h, r) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  },

  glowCircle(x, y, r, color, alpha) {
    const c = this.ctx;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    c.restore();
  },

  panel(x, y, w, h) {
    const c = this.ctx;
    c.save();
    c.fillStyle = PALETTE.panel;
    c.strokeStyle = PALETTE.panelEdge;
    c.lineWidth = 1;
    this.rr(x, y, w, h, 8);
    c.fill(); c.stroke();
    c.restore();
  },

  text(str, x, y, size, color, align, weight, font) {
    const c = this.ctx;
    c.save();
    c.font = (weight || 700) + ' ' + size + 'px ' + (font || 'Georgia, "Times New Roman", serif');
    c.textAlign = align || 'left';
    c.textBaseline = 'middle';
    c.fillStyle = color || PALETTE.text;
    c.fillText(str, x, y);
    c.restore();
  },

  /* ---------------- backdrop: 4 parallax layers + ambient light ---------------- */
  drawBackground() {
    const c = this.ctx;
    const g = c.createLinearGradient(0, 0, 0, CFG.H);
    g.addColorStop(0, PALETTE.bgDeep);
    g.addColorStop(0.6, PALETTE.bgMid);
    g.addColorStop(1, '#0a0618');
    c.fillStyle = g;
    c.fillRect(0, 0, CFG.W, CFG.H);
    // Layer 1 — far nebula glow.
    for (const n of this.nebulae) this.glowCircle(n.x, n.y, n.r, n.c, 0.5);
    // Layer 2 — wreck silhouettes of dead freighters (with lit windows).
    c.save();
    for (const w of this.wrecks) {
      c.save();
      c.translate(w.x, w.y);
      c.rotate(w.rot);
      c.fillStyle = 'rgba(8,12,24,0.9)';
      c.shadowColor = 'rgba(0,0,0,0.8)'; c.shadowBlur = 18; c.shadowOffsetY = 8;
      this.rr(-w.w / 2, -w.h / 2, w.w, w.h, 6);
      c.fill();
      c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
      c.strokeStyle = 'rgba(127,227,255,0.18)';
      c.lineWidth = 1; c.stroke();
      c.fillStyle = 'rgba(255,201,87,' + (0.25 + w.lit * 0.55) + ')';
      for (let i = 0; i < 4; i++) c.fillRect(-w.w / 2 + 10 + i * (w.w - 20) / 3, -2, 4, 4);
      c.restore();
    }
    c.restore();
    // Layer 3 — belt field: tumbling rock shards, shaded.
    for (const b of this.belt) {
      c.save();
      c.translate(b.x, b.y);
      c.rotate(b.rot);
      const rg = c.createRadialGradient(-b.r * 0.3, -b.r * 0.3, 1, 0, 0, b.r * 1.2);
      rg.addColorStop(0, 'rgba(120,130,160,' + b.shade + ')');
      rg.addColorStop(1, 'rgba(20,24,40,' + b.shade + ')');
      c.fillStyle = rg;
      c.beginPath();
      c.moveTo(-b.r, 0); c.lineTo(-b.r * 0.4, -b.r * 0.8); c.lineTo(b.r * 0.8, -b.r * 0.4);
      c.lineTo(b.r, b.r * 0.5); c.lineTo(-b.r * 0.3, b.r * 0.9);
      c.closePath(); c.fill();
      c.restore();
    }
    // Layer 4 — star field with twinkle.
    for (const s of this.stars) {
      const tw = 0.5 + 0.5 * Math.sin(G.time * 2 + s.tw);
      c.fillStyle = 'rgba(234,246,255,' + (0.35 + 0.55 * tw) + ')';
      c.beginPath(); c.arc(s.x, s.y, s.r, 0, Math.PI * 2); c.fill();
    }
  },

  /* ---------------- the Firefly ---------------- */
  drawShip() {
    const c = this.ctx;
    const p = G.player;
    if (!p.alive) return;
    c.save();
    c.translate(p.x, p.y);
    // Volumetric headlamp cone toward the aim.
    c.save();
    c.rotate(p.angle);
    const cone = c.createLinearGradient(0, 0, 340, 0);
    cone.addColorStop(0, 'rgba(255,240,180,0.22)');
    cone.addColorStop(1, 'rgba(255,240,180,0)');
    c.fillStyle = cone;
    c.beginPath();
    c.moveTo(18, 0); c.lineTo(340, -55); c.lineTo(340, 55); c.closePath(); c.fill();
    c.restore();
    // Engine trail glow.
    const tx = -Math.cos(p.angle) * 26, ty = -Math.sin(p.angle) * 26;
    this.glowCircle(tx, ty, 26, '#ff8a5e', 0.7);
    // Soft drop shadow.
    c.save();
    c.translate(4, 7);
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.beginPath(); c.ellipse(0, 0, 24, 10, p.angle, 0, Math.PI * 2); c.fill();
    c.restore();
    // Hull: radial-gradient plating, rotated to aim.
    c.save();
    c.rotate(p.angle);
    const hull = c.createRadialGradient(-6, -8, 2, 0, 0, 30);
    hull.addColorStop(0, '#d8f4ff');
    hull.addColorStop(0.45, '#7fb8d8');
    hull.addColorStop(1, '#2a5570');
    c.fillStyle = hull;
    c.shadowColor = 'rgba(127,227,255,0.6)'; c.shadowBlur = 16;
    c.beginPath();
    c.moveTo(26, 0); c.lineTo(6, -11); c.lineTo(-16, -9); c.lineTo(-22, 0); c.lineTo(-16, 9); c.lineTo(6, 11);
    c.closePath(); c.fill();
    c.shadowBlur = 0;
    // Specular rim light along the top edge.
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(26, 0); c.lineTo(6, -11); c.lineTo(-16, -9); c.stroke();
    // Lantern prow: warm glowing lamp.
    this.glowCircle(24, 0, 12, '#ffd94a', 0.9);
    c.fillStyle = '#fff3b0';
    c.beginPath(); c.arc(24, 0, 4.5, 0, Math.PI * 2); c.fill();
    // Cockpit glass.
    const glass = c.createRadialGradient(4, -3, 1, 6, 0, 9);
    glass.addColorStop(0, '#eafcff');
    glass.addColorStop(1, '#1b4a66');
    c.fillStyle = glass;
    c.beginPath(); c.ellipse(6, 0, 7, 4.5, 0, 0, Math.PI * 2); c.fill();
    // Hull plates + rivets.
    c.strokeStyle = 'rgba(20,60,90,0.7)';
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(-4, -8); c.lineTo(-2, 8); c.stroke();
    c.fillStyle = 'rgba(20,60,90,0.8)';
    c.beginPath(); c.arc(-10, -5, 1.2, 0, Math.PI * 2); c.arc(-10, 5, 1.2, 0, Math.PI * 2); c.fill();
    c.restore();
    // Invulnerability shimmer.
    if (p.invulnT > 0 && Math.floor(G.time * 12) % 2 === 0) {
      c.globalAlpha = 0.5;
      c.strokeStyle = '#7fe3ff'; c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, 30, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }
    // Dash cooldown ring.
    if (G.dashCd > 0) {
      c.strokeStyle = 'rgba(127,227,255,0.5)'; c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - G.dashCd / CFG.DASH_CD)); c.stroke();
    }
    c.restore();
  },

  /* ---------------- enemies ---------------- */
  drawEnemy(e) {
    const c = this.ctx;
    c.save();
    c.translate(e.x, e.y);
    c.shadowColor = 'rgba(0,0,0,0.7)'; c.shadowBlur = 14; c.shadowOffsetY = 6;
    switch (e.type) {
      case 'mine-drone': {
        const blink = e.blink > 0.5;
        const g = c.createRadialGradient(-4, -4, 2, 0, 0, e.r + 6);
        g.addColorStop(0, blink ? '#ffd2d6' : '#8a2a34');
        g.addColorStop(0.6, blink ? '#ff4d5e' : '#5e1a24');
        g.addColorStop(1, '#1c060a');
        c.fillStyle = g;
        c.beginPath(); c.arc(0, 0, e.r, 0, Math.PI * 2); c.fill();
        c.shadowBlur = 0;
        c.strokeStyle = blink ? '#fff' : '#ff8a9a'; c.lineWidth = 1.5;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + e.t;
          c.beginPath();
          c.moveTo(Math.cos(a) * e.r * 0.8, Math.sin(a) * e.r * 0.8);
          c.lineTo(Math.cos(a) * (e.r + 6), Math.sin(a) * (e.r + 6));
          c.stroke();
        }
        c.fillStyle = blink ? '#fff' : '#ffb3ba';
        c.beginPath(); c.arc(0, 0, 4, 0, Math.PI * 2); c.fill();
        if (blink) this.glowCircle(0, 0, e.r + 18, '#ff4d5e', 0.5);
        break;
      }
      case 'shard-fang': {
        c.rotate(e.state === 'dart' ? e.angle : Math.atan2(G.player.y - e.y, G.player.x - e.x));
        const g = c.createLinearGradient(-e.r, 0, e.r * 1.4, 0);
        g.addColorStop(0, '#5e2a10'); g.addColorStop(0.6, '#ff8a5e'); g.addColorStop(1, '#ffe0c2');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(e.r * 1.5, 0); c.lineTo(-e.r * 0.6, -e.r * 0.8); c.lineTo(-e.r, 0); c.lineTo(-e.r * 0.6, e.r * 0.8);
        c.closePath(); c.fill();
        c.shadowBlur = 0;
        c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(e.r * 1.5, 0); c.lineTo(-e.r * 0.6, -e.r * 0.8); c.stroke();
        if (e.state === 'aim') {
          c.strokeStyle = 'rgba(255,138,94,0.7)'; c.setLineDash([4, 5]);
          c.beginPath(); c.moveTo(0, 0); c.lineTo(120, 0); c.stroke();
          c.setLineDash([]);
        }
        break;
      }
      case 'coil-serpent': {
        c.shadowBlur = 0;
        for (let i = e.segments.length - 1; i >= 0; i--) {
          const s = e.segments[i];
          const rr = e.r - i * 1.6;
          const g = c.createRadialGradient(s.x - e.x - 3, s.y - e.y - 3, 1, s.x - e.x, s.y - e.y, rr + 4);
          g.addColorStop(0, i === 0 ? '#d8ffe9' : '#5effc7');
          g.addColorStop(1, '#0b3a2c');
          c.fillStyle = g;
          c.beginPath(); c.arc(s.x - e.x, s.y - e.y, rr, 0, Math.PI * 2); c.fill();
          c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1;
          c.beginPath(); c.arc(s.x - e.x, s.y - e.y, rr, Math.PI * 0.9, Math.PI * 1.7); c.stroke();
        }
        const h = e.segments[0];
        c.fillStyle = '#ff4d5e';
        c.beginPath(); c.arc(h.x - e.x - 5, h.y - e.y - 4, 2, 0, Math.PI * 2); c.arc(h.x - e.x + 5, h.y - e.y - 4, 2, 0, Math.PI * 2); c.fill();
        break;
      }
      case 'rust-mite': {
        c.shadowBlur = 0;
        for (const m of e.mites) {
          const mx = m.x - e.x, my = m.y - e.y;
          const g = c.createRadialGradient(mx - 2, my - 2, 1, mx, my, 11);
          g.addColorStop(0, '#e8b878'); g.addColorStop(1, '#4a2c10');
          c.fillStyle = g;
          c.beginPath(); c.arc(mx, my, 8, 0, Math.PI * 2); c.fill();
          c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1;
          c.beginPath(); c.moveTo(mx - 8, my); c.lineTo(mx - 13, my - 4); c.moveTo(mx - 8, my); c.lineTo(mx - 13, my + 4); c.stroke();
        }
        break;
      }
      case 'magnet-maw': {
        if (e.pull) {
          c.strokeStyle = 'rgba(183,140,255,0.8)'; c.lineWidth = 2;
          c.beginPath(); c.arc(0, 0, e.r + 18 + Math.sin(e.t * 6) * 6, 0, Math.PI * 2); c.stroke();
          c.beginPath(); c.arc(0, 0, e.r + 34 + Math.sin(e.t * 6 + 1) * 6, 0, Math.PI * 2); c.stroke();
        }
        const g = c.createRadialGradient(-6, -6, 2, 0, 0, e.r + 8);
        g.addColorStop(0, '#e8dcff'); g.addColorStop(0.5, '#7a4fd0'); g.addColorStop(1, '#1c0a3a');
        c.fillStyle = g;
        c.beginPath(); c.arc(0, 0, e.r, 0, Math.PI * 2); c.fill();
        c.shadowBlur = 0;
        // Horseshoe magnet arms.
        c.strokeStyle = '#d8c8ff'; c.lineWidth = 5; c.lineCap = 'round';
        c.beginPath(); c.arc(0, 0, e.r * 0.55, Math.PI * 0.15, Math.PI * 0.85); c.stroke();
        c.fillStyle = '#1c0a3a';
        c.beginPath(); c.arc(-e.r * 0.5, -e.r * 0.28, 5, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(e.r * 0.5, -e.r * 0.28, 5, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1.4;
        c.beginPath(); c.arc(0, 0, e.r, Math.PI * 1.1, Math.PI * 1.6); c.stroke();
        break;
      }
      case 'gristle': {
        // The Dreadnought: a hulking armoured hull with gun batteries.
        const g = c.createRadialGradient(-20, -24, 6, 0, 0, e.r + 26);
        g.addColorStop(0, '#8a7a68'); g.addColorStop(0.5, '#4a3a2c'); g.addColorStop(1, '#140c08');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(-e.r * 0.9, -e.r * 0.4); c.lineTo(-e.r * 0.5, -e.r * 0.85); c.lineTo(e.r * 0.6, -e.r * 0.8);
        c.lineTo(e.r, -e.r * 0.3); c.lineTo(e.r * 0.8, e.r * 0.6); c.lineTo(0, e.r * 0.95); c.lineTo(-e.r * 0.8, e.r * 0.5);
        c.closePath(); c.fill();
        c.shadowBlur = 0;
        c.strokeStyle = 'rgba(255,210,160,0.6)'; c.lineWidth = 2;
        c.beginPath();
        c.moveTo(-e.r * 0.9, -e.r * 0.4); c.lineTo(-e.r * 0.5, -e.r * 0.85); c.lineTo(e.r * 0.6, -e.r * 0.8); c.stroke();
        // Gun batteries.
        c.fillStyle = '#2c2018';
        for (const bx of [-38, 0, 38]) { c.beginPath(); c.arc(bx, e.r * 0.35, 10, 0, Math.PI * 2); c.fill(); }
        c.fillStyle = '#ff4d5e';
        for (const bx of [-38, 0, 38]) { c.beginPath(); c.arc(bx, e.r * 0.35, 4, 0, Math.PI * 2); c.fill(); }
        // Glowing core eye.
        this.glowCircle(0, -e.r * 0.25, 26, '#ff4d5e', 0.8);
        c.fillStyle = '#ffd2d6';
        c.beginPath(); c.arc(0, -e.r * 0.25, 9, 0, Math.PI * 2); c.fill();
        // Armour plates.
        c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(-e.r * 0.6, 0); c.lineTo(e.r * 0.6, 0); c.moveTo(-e.r * 0.4, e.r * 0.4); c.lineTo(e.r * 0.4, e.r * 0.4); c.stroke();
        // Boss HP bar above the hull.
        const w = 150;
        c.fillStyle = 'rgba(0,0,0,0.6)';
        this.rr(-w / 2, -e.r - 26, w, 10, 5); c.fill();
        c.fillStyle = '#ff4d5e';
        this.rr(-w / 2, -e.r - 26, w * clamp(e.hp / e.maxHp, 0, 1), 10, 5); c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1;
        this.rr(-w / 2, -e.r - 26, w, 10, 5); c.stroke();
        this.text('GRISTLE', 0, -e.r - 38, 15, '#ffb3ba', 'center', 800);
        break;
      }
    }
    c.restore();
    // First-sight name tag for normal enemies.
    if (e.type !== 'gristle' && e.t < 1.6) {
      const a = clamp(1.6 - e.t, 0, 1);
      this.text(ENEMIES[e.type].label, e.x, e.y - e.r - 14, 13, 'rgba(234,246,255,' + a + ')', 'center', 800);
    }
  },

  drawPickups() {
    const c = this.ctx;
    for (const pk of G.pickups) {
      const def = PICKUPS[pk.type];
      const bob = Math.sin(pk.t * 3) * 3;
      c.save();
      c.translate(pk.x, pk.y + bob);
      c.shadowColor = def.color; c.shadowBlur = 14;
      if (pk.type === 'star-cell') {
        this.glowCircle(0, 0, 20, def.color, 0.7);
        c.fillStyle = def.color;
        c.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + pk.t;
          const r = i % 2 === 0 ? 13 : 5;
          c[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
        }
        c.closePath(); c.fill();
        c.shadowBlur = 0;
        c.fillStyle = PALETTE.starCellCore;
        c.beginPath(); c.arc(0, 0, 4, 0, Math.PI * 2); c.fill();
      } else {
        const g = c.createRadialGradient(-3, -3, 1, 0, 0, 15);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, def.color); g.addColorStop(1, '#0a1226');
        c.fillStyle = g;
        c.beginPath(); c.arc(0, 0, 12, 0, Math.PI * 2); c.fill();
        c.shadowBlur = 0;
        c.fillStyle = '#0a1226';
        c.font = '800 11px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        const sym = { 'hull-plate': 'H', 'overcharge': 'W', 'magnet': 'M', 'time-shard': 'T' }[pk.type];
        c.fillText(sym, 0, 0);
        c.strokeStyle = def.color; c.lineWidth = 1.5;
        c.beginPath(); c.arc(0, 0, 12, 0, Math.PI * 2); c.stroke();
      }
      c.restore();
    }
  },

  drawBullets() {
    const c = this.ctx;
    for (const b of G.bullets) {
      c.save();
      c.shadowColor = b.color; c.shadowBlur = 10;
      const g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 2.4);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, b.color); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(b.x, b.y, b.r * 2.4, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  },

  drawParticles() {
    const c = this.ctx;
    for (const pt of G.particles) {
      const a = 1 - pt.t / pt.life;
      this.glowCircle(pt.x, pt.y, pt.r * 2.4, pt.color, a * 0.8);
    }
  },

  drawFloaters() {
    for (const f of G.floaters) {
      const a = clamp(1 - f.t / f.life, 0, 1);
      this.text(f.text, f.x, f.y, f.big ? 20 : 15, 'rgba(234,246,255,' + a + ')', 'center', 800);
    }
  },

  drawBanners() {
    const c = this.ctx;
    let y = 190;
    for (const b of G.banners) {
      const a = clamp(Math.min(b.t * 4, (b.life - b.t) * 2), 0, 1);
      c.save();
      c.globalAlpha = a;
      this.text(b.text, CFG.W / 2, y, 44, b.color, 'center', 900);
      if (b.sub) this.text(b.sub, CFG.W / 2, y + 36, 17, PALETTE.textDim, 'center', 700);
      c.restore();
      y += 96;
    }
  },

  /* ---------------- HUD: every corner a readable system ---------------- */
  drawHUD() {
    const c = this.ctx;
    // Top-left: lives as ship icons + objective line.
    for (let i = 0; i < CFG.LIVES; i++) {
      const x = 30 + i * 34, y = 32;
      c.save();
      c.translate(x, y);
      c.rotate(-Math.PI / 2);
      if (i < G.lives) {
        const g = c.createRadialGradient(0, 0, 1, 0, 0, 14);
        g.addColorStop(0, '#d8f4ff'); g.addColorStop(1, '#2a5570');
        c.fillStyle = g;
        c.beginPath(); c.moveTo(14, 0); c.lineTo(2, -6); c.lineTo(-10, 0); c.lineTo(2, 6); c.closePath(); c.fill();
      } else {
        c.strokeStyle = 'rgba(157,184,204,0.5)'; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(14, 0); c.lineTo(2, -6); c.lineTo(-10, 0); c.lineTo(2, 6); c.closePath(); c.stroke();
      }
      c.restore();
    }
    this.text('SALVAGE ' + G.cells + ' CELLS — BELT ' + G.wave + '/' + CFG.WAVES, 24, 62, 14, PALETTE.textDim, 'left', 700);
    // Top-center: score, large; combo under it.
    this.text(fmt(G.score), CFG.W / 2, 30, 34, '#ffffff', 'center', 900);
    const comboCol = G.combo >= 6 ? '#5effc7' : G.combo >= 3 ? '#ffd94a' : PALETTE.textDim;
    this.text('COMBO x' + G.combo + (G.comboChain > 0 ? '  ·  CHAIN ' + G.comboChain : ''), CFG.W / 2, 60, 16, comboCol, 'center', 800);
    // Top-right: wave number + best.
    this.text('WAVE ' + G.wave + ' / ' + CFG.WAVES, CFG.W - 24, 30, 22, '#ffffff', 'right', 900);
    this.text('BEST ' + fmt(G.best), CFG.W - 24, 58, 14, PALETTE.textDim, 'right', 700);
    // Bottom-left: hull bar.
    this.text('HULL', 24, CFG.H - 52, 14, PALETTE.textDim, 'left', 800);
    const bw = 180;
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.6)';
    this.rr(24, CFG.H - 44, bw, 14, 7); c.fill();
    const hf = clamp(G.hull / CFG.HULL_MAX, 0, 1);
    const hg = c.createLinearGradient(24, 0, 24 + bw, 0);
    hg.addColorStop(0, '#2a6f8f'); hg.addColorStop(1, '#7fe3ff');
    c.fillStyle = hg;
    this.rr(24, CFG.H - 44, bw * hf, 14, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1;
    this.rr(24, CFG.H - 44, bw, 14, 7); c.stroke();
    c.restore();
    this.text(G.hull + ' / ' + CFG.HULL_MAX, 212, CFG.H - 37, 14, '#eaf6ff', 'left', 800);
    // Bottom-right: weapon level + dash cooldown.
    const w = WEAPONS[G.weaponLevel];
    this.text('WEAPON ' + w.name + '  Lv' + G.weaponLevel + (G.overchargeT > 0 ? '  OVER ' + Math.ceil(G.overchargeT) + 's' : ''), CFG.W - 24, CFG.H - 52, 14, w.color, 'right', 800);
    const dashFrac = clamp(1 - G.dashCd / CFG.DASH_CD, 0, 1);
    this.text('DASH ' + (G.dashCd <= 0 ? 'READY [SHIFT]' : Math.ceil(G.dashCd * 10) / 10 + 's'), CFG.W - 24, CFG.H - 30, 14, G.dashCd <= 0 ? '#5effc7' : PALETTE.textDim, 'right', 700);
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.6)';
    this.rr(CFG.W - 204, CFG.H - 24, 180, 6, 3); c.fill();
    c.fillStyle = G.dashCd <= 0 ? '#5effc7' : '#2a6f8f';
    this.rr(CFG.W - 204, CFG.H - 24, 180 * dashFrac, 6, 3); c.fill();
    c.restore();
    // Active effect timers, bottom-center.
    const eff = [];
    if (G.magnetT > 0) eff.push('MAGNET ' + Math.ceil(G.magnetT) + 's');
    if (G.slowT > 0) eff.push('TIME-SHARD ' + Math.ceil(G.slowT) + 's');
    if (eff.length) this.text(eff.join('   ·   '), CFG.W / 2, CFG.H - 30, 14, '#b78cff', 'center', 800);
    // Graze flash vignette.
    if (G.grazeFlash > 0) {
      c.save();
      c.globalAlpha = G.grazeFlash * 0.35;
      c.strokeStyle = '#5effc7'; c.lineWidth = 6;
      c.strokeRect(3, 3, CFG.W - 6, CFG.H - 6);
      c.restore();
    }
  },

  /* ---------------- state screens ---------------- */
  drawTitle() {
    const c = this.ctx;
    // Hollowgate station silhouette, centre-left, behind the title.
    c.save();
    c.translate(210, 470);
    const sg = c.createRadialGradient(-40, -60, 10, 0, 0, 260);
    sg.addColorStop(0, 'rgba(127,227,255,0.25)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg;
    c.beginPath(); c.arc(0, 0, 260, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#0a1424';
    c.shadowColor = 'rgba(0,0,0,0.8)'; c.shadowBlur = 24;
    this.rr(-150, -70, 300, 140, 18); c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = 'rgba(127,227,255,0.4)'; c.lineWidth = 1.5;
    this.rr(-150, -70, 300, 140, 18); c.stroke();
    c.fillStyle = 'rgba(255,201,87,0.85)';
    for (let i = 0; i < 10; i++) c.fillRect(-130 + i * 26, -46, 12, 8);
    c.fillStyle = '#7fe3ff';
    c.font = '800 15px Georgia, serif'; c.textAlign = 'center';
    c.fillText('H O L L O W G A T E', 0, 8);
    c.fillStyle = PALETTE.textDim;
    c.font = '700 11px Georgia, serif';
    c.fillText('DEAD STATION · DOCK 7', 0, 30);
    c.restore();
    // Docked Firefly with headlamp on, off to the right so the cone
    // never crosses the centre title text.
    const p = G.player;
    const saveAngle = p.angle;
    p.angle = -Math.PI / 2 + 0.9;
    const saveX = p.x, saveY = p.y;
    p.x = 1060; p.y = 560;
    this.drawShip();
    p.x = saveX; p.y = saveY; p.angle = saveAngle;
    // Title block.
    this.text('STARLIGHT SALVAGE', CFG.W / 2, 150, 64, '#ffffff', 'center', 900);
    this.text("KESSA'S LAST RUN", CFG.W / 2, 205, 26, PALETTE.gold, 'center', 800);
    this.text('COLLECT STAR-CELLS · DODGE THE MINES · GRAZE FOR COMBO x8', CFG.W / 2, 245, 17, PALETTE.textDim, 'center', 700);
    // Inventory strip: the one-sentence pitch with counts.
    this.panel(CFG.W / 2 - 430, 280, 860, 44);
    this.text('1 SHIP · 6 ENEMY TYPES · 5 PICKUPS · 10 WAVES · 3 LIVES · BOSS GRISTLE x2', CFG.W / 2, 302, 16, '#eaf6ff', 'center', 800);
    // Controls bar.
    this.panel(CFG.W / 2 - 430, 340, 860, 52);
    this.text('WASD / ARROWS MOVE  ·  MOUSE AIM  ·  CLICK / SPACE FIRE  ·  SHIFT DASH  ·  P PAUSE  ·  R RESTART  ·  M MUTE', CFG.W / 2, 366, 15, PALETTE.textDim, 'center', 700);
    this.text('PRESS ENTER TO FLY', CFG.W / 2, 448, 22, '#5effc7', 'center', 900);
    if (G.best > 0) this.text('BEST SCORE ' + fmt(G.best), CFG.W / 2, 540, 16, PALETTE.gold, 'center', 800);
    this.text('THE BELT KEEPS THE REST', CFG.W / 2, 640, 13, 'rgba(157,184,204,0.7)', 'center', 700);
  },

  drawWaveClear() {
    const c = this.ctx;
    c.save();
    c.fillStyle = 'rgba(4,6,15,0.55)';
    c.fillRect(0, 0, CFG.W, CFG.H);
    c.restore();
    this.text('WAVE ' + G.wave + ' CLEAR', CFG.W / 2, 250, 54, '#5effc7', 'center', 900);
    this.text('BONUS +' + fmt(500 + 100 * G.wave) + '  ·  CELLS ' + G.cells + '  ·  KILLS ' + G.stats.kills, CFG.W / 2, 310, 20, '#eaf6ff', 'center', 700);
    this.text('SCORE ' + fmt(G.score) + '  ·  COMBO x' + G.combo, CFG.W / 2, 345, 20, '#ffd94a', 'center', 800);
    this.text('NEXT WAVE INCOMING…', CFG.W / 2, 400, 17, PALETTE.textDim, 'center', 700);
  },

  drawBossWarning() {
    const c = this.ctx;
    const pulse = 0.5 + 0.5 * Math.sin(G.time * 8);
    c.save();
    c.globalAlpha = 0.25 + pulse * 0.2;
    c.fillStyle = '#ff4d5e';
    c.fillRect(0, 0, CFG.W, CFG.H);
    c.restore();
    this.text('WARNING', CFG.W / 2, 300, 72, '#ff4d5e', 'center', 900);
    this.text('DREADNOUGHT GRISTLE APPROACHES', CFG.W / 2, 365, 26, '#ffffff', 'center', 800);
    this.text('WAVE ' + G.wave + ' — 3 ATTACK PHASES: MINE FAN · SERPENT SPAWN · MAGNET SWEEP', CFG.W / 2, 405, 17, PALETTE.textDim, 'center', 700);
  },

  drawPaused() {
    const c = this.ctx;
    c.save();
    c.fillStyle = 'rgba(4,6,15,0.7)';
    c.fillRect(0, 0, CFG.W, CFG.H);
    c.restore();
    this.text('PAUSED', CFG.W / 2, 300, 56, '#ffffff', 'center', 900);
    this.text('P — RESUME    ·    R — RESTART RUN', CFG.W / 2, 360, 19, PALETTE.textDim, 'center', 700);
    this.text('SCORE ' + fmt(G.score) + '  ·  WAVE ' + G.wave + ' / ' + CFG.WAVES + '  ·  CELLS ' + G.cells, CFG.W / 2, 400, 17, '#ffd94a', 'center', 800);
  },

  drawGameOver() {
    const c = this.ctx;
    c.save();
    c.fillStyle = 'rgba(4,6,15,0.72)';
    c.fillRect(0, 0, CFG.W, CFG.H);
    c.restore();
    this.text('RUN OVER — THE BELT KEEPS THE REST', CFG.W / 2, 170, 40, '#ff4d5e', 'center', 900);
    this.text(G.deathCause, CFG.W / 2, 222, 22, '#ffb3ba', 'center', 800);
    this.text('FINAL SCORE', CFG.W / 2, 300, 18, PALETTE.textDim, 'center', 700);
    this.text(fmt(G.score), CFG.W / 2, 355, 68, '#ffffff', 'center', 900);
    this.text('BEST ' + fmt(G.best), CFG.W / 2, 415, 18, PALETTE.gold, 'center', 800);
    // Stats strip.
    this.panel(CFG.W / 2 - 330, 450, 660, 64);
    this.text('CELLS SALVAGED ' + G.cells, CFG.W / 2 - 300, 470, 17, '#ffd94a', 'left', 800);
    this.text('WAVES CLEARED ' + G.wavesCleared + ' / ' + CFG.WAVES, CFG.W / 2 - 300, 500, 17, '#7fe3ff', 'left', 800);
    this.text('KILLS ' + G.stats.kills + '  ·  GRAZES ' + G.stats.grazes, CFG.W / 2 + 300, 470, 17, '#5effc7', 'right', 800);
    this.text('SHOTS FIRED ' + G.stats.shots, CFG.W / 2 + 300, 500, 17, PALETTE.textDim, 'right', 800);
    this.text('R — FLY AGAIN', CFG.W / 2, 570, 24, '#5effc7', 'center', 900);
    this.text('ENTER — TITLE', CFG.W / 2, 606, 15, PALETTE.textDim, 'center', 700);
  },

  /* ---------------- frame ---------------- */
  frame() {
    const c = this.ctx;
    c.save();
    if (G.shake > 0) c.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
    this.drawBackground();
    // Light layer 1: ambient nebula glow is in the background.
    // Light layer 2: headlamp cone is drawn with the ship.
    this.drawPickups();
    for (const e of G.enemies) this.drawEnemy(e);
    this.drawBullets();
    // Title draws its own docked Firefly; the live ship stays hidden there.
    if (G.state !== 'title') this.drawShip();
    this.drawParticles();
    this.drawFloaters();
    // Light layer 3: explosion flash over the frame.
    if (G.flash > 0) {
      c.save();
      c.globalAlpha = G.flash * 0.45;
      const fg = c.createRadialGradient(CFG.W / 2, CFG.H / 2, 60, CFG.W / 2, CFG.H / 2, 700);
      fg.addColorStop(0, 'rgba(255,180,120,0.9)');
      fg.addColorStop(1, 'rgba(255,180,120,0)');
      c.fillStyle = fg;
      c.fillRect(0, 0, CFG.W, CFG.H);
      c.restore();
    }
    this.drawBanners();
    if (G.state !== 'title') this.drawHUD();
    if (G.state === 'title') this.drawTitle();
    if (G.state === 'waveclear') this.drawWaveClear();
    if (G.state === 'bosswarning') this.drawBossWarning();
    if (G.state === 'paused') this.drawPaused();
    if (G.state === 'gameover') this.drawGameOver();
    c.restore();
  },
};
