/* input.js — keyboard + mouse. Every control answers in the same frame
   it is pressed: edge-triggered actions are consumed by main.js each tick. */
'use strict';

const Input = {
  keys: {},
  pressed: {},   // edge: true only on the frame the key went down
  mouse: { x: 640, y: 360, down: false },
  canvas: null,

  init(canvas) {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed[e.code] = true;
      this.keys[e.code] = true;
      AudioSys.ensure();
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.mouse.down = false; });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (CFG.W / r.width);
      this.mouse.y = (e.clientY - r.top) * (CFG.H / r.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.mouse.down = true;
      AudioSys.ensure();
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (CFG.W / r.width);
      this.mouse.y = (e.clientY - r.top) * (CFG.H / r.height);
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  },

  down(code) { return !!this.keys[code]; },
  hit(code) { return !!this.pressed[code]; },
  clearPressed() { this.pressed = {}; },

  moveX() {
    let x = 0;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    return x;
  },
  moveY() {
    let y = 0;
    if (this.down('KeyW') || this.down('ArrowUp')) y -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y += 1;
    return y;
  },
  firing() { return this.mouse.down || this.down('Space'); },
};
