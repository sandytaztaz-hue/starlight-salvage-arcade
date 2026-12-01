/* config.js — tuning: canvas, waves, enemy stats, scoring, palette.
   STARLIGHT SALVAGE: Kessa's Last Run. One rule in ten seconds:
   collect star-cells, dodge the mines. */
'use strict';

const CFG = {
  W: 1280,
  H: 720,
  PLAYER_R: 16,
  PLAYER_SPEED: 340,
  DASH_SPEED: 980,
  DASH_TIME: 0.18,
  DASH_CD: 0.8,
  FIRE_RATE: 0.13,
  BULLET_SPEED: 720,
  GRAZE_R: 46,
  COMBO_MAX: 8,
  LIVES: 3,
  HULL_MAX: 3,
  WAVES: 10,
  BOSS_WAVES: [5, 10],
  CELLS_PER_WAVE: 12,
  OVERCHARGE_TIME: 15,
  MAGNET_TIME: 10,
  SLOW_TIME: 6,
  SLOW_FACTOR: 0.45,
};

const PALETTE = {
  bgDeep: '#04060f',
  bgMid: '#0a1226',
  nebulaA: '#1b2f5e',
  nebulaB: '#3d1e5e',
  nebulaC: '#0e3a4a',
  starCell: '#ffd94a',
  starCellCore: '#fff3b0',
  hull: '#7fe3ff',
  hullDim: '#2a6f8f',
  danger: '#ff4d5e',
  dangerSoft: '#ff8a5e',
  mint: '#5effc7',
  violet: '#b78cff',
  panel: 'rgba(6,12,28,0.78)',
  panelEdge: 'rgba(127,227,255,0.45)',
  text: '#eaf6ff',
  textDim: '#9db8cc',
  gold: '#ffc857',
};

/* Enemy stat table: hp, radius, score, speed, behaviour notes. */
const ENEMIES = {
  'mine-drone':   { hp: 1, r: 15, score: 150, speed: 42,  label: 'MINE-DRONE',   color: '#ff4d5e' },
  'shard-fang':   { hp: 2, r: 13, score: 200, speed: 300, label: 'SHARD-FANG',   color: '#ff8a5e' },
  'coil-serpent': { hp: 3, r: 14, score: 300, speed: 120, label: 'COIL-SERPENT', color: '#5effc7' },
  'rust-mite':    { hp: 1, r: 8,  score: 50,  speed: 170, label: 'RUST-MITE',    color: '#c98f4e' },
  'magnet-maw':   { hp: 5, r: 24, score: 400, speed: 55,  label: 'MAGNET-MAW',   color: '#b78cff' },
  'gristle':      { hp: 220, r: 64, score: 5000, speed: 34, label: 'GRISTLE',    color: '#ff4d5e' },
};

const PICKUPS = {
  'star-cell':  { label: 'STAR-CELL',  color: '#ffd94a', score: 100 },
  'hull-plate': { label: 'HULL-PLATE', color: '#7fe3ff', score: 0 },
  'overcharge': { label: 'OVERCHARGE', color: '#ff8a5e', score: 0 },
  'magnet':     { label: 'MAGNET',     color: '#b78cff', score: 0 },
  'time-shard': { label: 'TIME-SHARD', color: '#5effc7', score: 0 },
};

const WEAPONS = {
  1: { name: 'PULSE',  shots: 1, spread: 0,    dmg: 1, speed: 760, color: '#7fe3ff' },
  2: { name: 'SPREAD', shots: 3, spread: 0.22, dmg: 1, speed: 720, color: '#ffd94a' },
  3: { name: 'LANCE',  shots: 1, spread: 0,    dmg: 3, speed: 980, color: '#ff8a5e', pierce: true },
};

/* Wave composition: each entry spawns {type, count} with a stagger.
   Density and speed scale with the wave number. Boss waves 5 and 10
   open with the Dreadnought warning instead of a normal spawn list. */
function waveComp(n) {
  const d = 1 + (n - 1) * 0.12; // density scale
  const list = [];
  const add = (type, count) => list.push({ type, count: Math.max(1, Math.round(count * d)) });
  add('mine-drone', 4 + n);
  add('shard-fang', 2 + Math.floor(n * 0.8));
  if (n >= 2) add('coil-serpent', 1 + Math.floor(n / 2));
  if (n >= 3) add('rust-mite', 6 + n);
  if (n >= 4) add('magnet-maw', 1 + Math.floor((n - 3) / 2));
  return list;
}

function waveSpeedScale(n) { return 1 + (n - 1) * 0.07; }

/* Deterministic RNG (mulberry32) — staged screenshots must reproduce. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
function fmt(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
