// Carol / Canvas 2D. All coordinates use logical pixels. Durations use seconds.
export function clamp(x, min, max) {
  return Math.max(min, Math.min(x, max));
}

export function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
         a.y < b.y + b.h && a.y + a.h > b.y;
}

// The editor, the bundled player and custom scenes share this vocabulary.
// An action is data. Never interpret an expression, URL, or arbitrary property path.
export const behaviorEvents = Object.freeze({shard:'collect',checkpoint:'activate',
  platform:'land',player:'respawn',goal:'enter',spikes:'hit'});

export function validateBehaviors(scene) {
  const ids=new Map(scene.entities.map(e=>[e.id,e]));
  const record=x=>x!==null && typeof x==='object' && !Array.isArray(x);
  const between=(n,lo,hi)=>Number.isFinite(n) && n>=lo && n<=hi;
  for (const owner of scene.entities) {
    const fail=reason=>{ throw Error(owner.id+': '+reason); };
    if ('enabled' in owner && (owner.type==='player' || typeof owner.enabled!=='boolean'))
      fail('enabled must be a boolean on a non-player');
    if (!('on' in owner)) continue;
    if (!record(owner.on)) fail('expected an on object');
    for (const [event,actions] of Object.entries(owner.on)) {
      if (event!==behaviorEvents[owner.type]) fail('invalid event '+event+' for '+owner.type);
      if (!Array.isArray(actions) || !between(actions.length,1,8)) fail('expected 1..8 actions');
      for (const a of actions) {
        if (!record(a)) fail('expected an action object');
        const target='target' in a ? ids.get(a.target) : owner;
        if (!target) fail('unknown target '+a.target);
        if ('minScore' in a && !(Number.isInteger(a.minScore) && between(a.minScore,0,2000)))
          fail('minScore must be an integer in 0..2000');
        const keys=Object.keys(a).filter(k=>k!=='target' && k!=='minScore');
        if (keys.length!==1) fail('expected exactly one action');
        const key=keys[0], value=a[key];
        switch (key) {
          case 'burst':
            if (typeof value!=='string' || !/^#[a-fA-F0-9]{6}$/.test(value)) fail('expected #RRGGBB');
            break;
          case 'tone':
            if (!between(value,80,2000)) fail('tone must be in 80..2000 Hz');
            break;
          case 'enabled':
            if (target.type==='player' || typeof value!=='boolean') fail('cannot set enabled on '+target.id);
            break;
          case 'speed': case 'jump':
            if (target.type!=='player' || !between(value,1,3000)) fail(key+' needs a player and 1..3000');
            break;
          default: fail('unknown action '+key);
        }
      }
    }
  }
}

// Integrate a body against fixed platforms. The y sweep prevents a fast fall
// from crossing a thin ledge. A one-way platform only catches falling bodies.
export function moveBody(body, platforms, dt) {
  const oldX = body.x;
  body.x += body.vx * dt;
  for (const p of platforms) {
    if (p.enabled===false || p.oneWay || body.y + body.h <= p.y || body.y >= p.y + p.h) continue;
    if (oldX + body.w <= p.x && body.x + body.w > p.x) {
      body.x = p.x - body.w;
      body.vx = 0;
    } else if (oldX >= p.x + p.w && body.x < p.x + p.w) {
      body.x = p.x + p.w;
      body.vx = 0;
    }
  }
  const oldY = body.y;
  body.y += body.vy * dt;
  body.grounded = false;
  let support;
  for (const p of platforms) {
    if (p.enabled===false || body.x + body.w <= p.x || body.x >= p.x + p.w) continue;
    if (oldY + body.h <= p.y && body.y + body.h >= p.y && body.vy >= 0) {
      body.y = p.y - body.h;
      body.vy = 0;
      body.grounded = true;
      support = p;
    } else if (!p.oneWay && oldY >= p.y + p.h && body.y <= p.y + p.h && body.vy < 0) {
      body.y = p.y + p.h;
      body.vy = 0;
    }
  }
  return support;
}

export class GameLoop {
  constructor(update, draw, hz = 120) {
    if (!Number.isFinite(hz) || hz <= 0) throw new Error('Expected a positive tick rate');
    this.dt = 1 / hz;
    this.update = update;
    this.draw = draw;
    this.tick = this.tick.bind(this);
    this.running = false;
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.previous = performance.now();
    this.elapsed = 0;
    this.id = requestAnimationFrame(this.tick);
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.id);
  }
  tick(timestamp) {
    // A background tab must not simulate minutes of missed frames at once.
    const id = this.id;
    this.elapsed += clamp((timestamp - this.previous) / 1000, 0, 0.1);
    this.previous = timestamp;
    while (this.running && this.elapsed >= this.dt) {
      this.update(this.dt);
      if (id !== this.id) return; // restart inside a tick has already queued a frame
      this.elapsed -= this.dt;
    }
    this.draw(this.elapsed / this.dt);
    if (this.running && id === this.id) this.id = requestAnimationFrame(this.tick);
  }
}

const defaultKeys = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', KeyR: 'reset', Enter: 'enter'
};

export class Input {
  constructor(canvas, keys = defaultKeys) {
    this.enabled = true;
    this.down = new Map();
    this.edges = new Set();
    this.events = new AbortController();
    const opts = { signal: this.events.signal };
    const put = (id, action) => {
      if (!this.held(action)) this.edges.add(action);
      this.down.set(id, action);
    };
    window.addEventListener('keydown', e => {
      if (!this.enabled || e.defaultPrevented || e.metaKey || e.altKey || e.ctrlKey ||
          e.target.isContentEditable || e.target.closest?.('input,textarea,select')) return;
      const action = keys[e.code];
      if (!action || (e.code === 'Enter' && e.target.closest?.('button,a'))) return;
      e.preventDefault();
      if (!e.repeat) put(e.code, action);
    }, opts);
    window.addEventListener('keyup', e => this.down.delete(e.code), opts);
    window.addEventListener('blur', () => this.clear(), opts);
    const touch = e => {
      const box = canvas.getBoundingClientRect();
      const x = (e.clientX - box.left) / box.width;
      put(e.pointerId, x < 0.15 ? 'left' : x < 0.5 ? 'right' : 'jump');
    };
    canvas.addEventListener('pointerdown', e => {
      if (!this.enabled || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      touch(e);
    }, opts);
    canvas.addEventListener('pointermove', e => {
      if (this.enabled && this.down.has(e.pointerId)) touch(e);
    }, opts);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(name, e => this.down.delete(e.pointerId), opts);
    }
  }
  held(action) {
    for (const value of this.down.values()) if (value === action) return true;
    return false;
  }
  axis() {
    return Number(this.held('right')) - Number(this.held('left'));
  }
  pressed(action) {
    return this.edges.delete(action);
  }
  clear() {
    this.down.clear();
    this.edges.clear();
  }
  destroy() {
    this.events.abort();
    this.clear();
  }
}

export class Camera {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.x = this.y = 0;
  }
  lookAt(x, y, bounds) {
    this.x = clamp(x, 0, bounds.width - this.width);
    this.y = clamp(y, 0, bounds.height - this.height);
  }
  follow(target, bounds, dt) {
    const blend = 1 - Math.exp(-9 * dt);
    const left = target.x + target.w / 2 - this.width * 0.36;
    const top = target.y + target.h / 2 - this.height * 0.55;
    this.lookAt(this.x + (left - this.x) * blend, this.y + (top - this.y) * blend, bounds);
  }
}

export class Particles {
  constructor() {
    this.items = [];
  }
  emit(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 15 + Math.random() * 70;
      this.items.push({x, y, color, vx: Math.cos(angle)*speed,
        vy: Math.sin(angle)*speed - 35, ttl: 0.22 + Math.random()*0.45});
    }
  }
  update(dt) {
    this.items = this.items.filter(p => {
      p.vy += 136 * dt;
      p.y += p.vy * dt;
      p.x += p.vx * dt;
      return (p.ttl -= dt) > 0;
    });
  }
  draw(ctx) {
    ctx.save();
    for (const p of this.items) {
      ctx.globalAlpha = Math.min(1, p.ttl * 4);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
    }
    ctx.restore();
  }
}

export class Sound {
  constructor() {
    this.muted = false;
  }
  unlock() {
    if (!window.AudioContext || this.muted) return;
    this.context ??= new AudioContext();
    if (this.context.state === 'suspended') this.context.resume().catch(() => {});
  }
  tone(hz, duration, type = 'sine', endHz = hz) {
    const ctx = this.context;
    if (this.muted || !ctx || ctx.state !== 'running') return;
    const source = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime;
    source.type = type;
    source.frequency.setValueAtTime(hz, start);
    source.frequency.exponentialRampToValueAtTime(endHz, start + duration);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.055, start + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(gain).connect(ctx.destination);
    source.start(start);
    source.stop(start + duration);
  }
  destroy() {
    this.context?.close();
    this.context = null;
  }
}

export class Sprite {
  constructor(image, x = 0, y = 0, w = image.width, h = image.height) {
    Object.assign(this, {image, x, y, w, h});
  }
  draw(ctx, x, y, width = this.w, height = this.h, flip = false) {
    ctx.save();
    ctx.translate(Math.round(x) + (flip ? width : 0), Math.round(y));
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(this.image, this.x, this.y, this.w, this.h, 0, 0, width, height);
    ctx.restore();
  }
}

// Share simultaneous requests. Failed loads are evicted so a retry is possible.
export class Assets {
  constructor(base = import.meta.url) {
    this.base = base;
    this.cache = new Map();
  }
  load(name, kind, read) {
    const url = new URL(name, this.base);
    const key = kind + ':' + url.href;
    if (!this.cache.has(key)) {
      const task = read(url).catch(err => {
        if (this.cache.get(key) === task) this.cache.delete(key);
        throw err;
      });
      this.cache.set(key, task);
    }
    return this.cache.get(key);
  }
  image(name) {
    return this.load(name, 'image', async url => {
      const img = new Image();
      img.src = url.href;
      await img.decode();
      return img;
    });
  }
  json(name) {
    return this.load(name, 'json', async url => {
      const res = await fetch(url);
      if (!res.ok) throw Error(name + ' HTTP ' + res.status);
      return res.json();
    });
  }
  clear() {
    this.cache.clear();
  }
}

export class SpriteAnimation {
  constructor(frames, fps = 12, loop = true) {
    if (!frames.length || !Number.isFinite(fps) || fps <= 0) throw Error('Invalid animation');
    this.frames = frames;
    this.fps = fps;
    this.loop = loop;
    this.reset();
  }
  reset() {
    this.time = 0;
    this.index = 0;
    this.done = false;
  }
  update(dt) {
    this.time += dt;
    const frame = Math.floor(this.time * this.fps);
    this.done = !this.loop && frame >= this.frames.length;
    this.index = this.done ? this.frames.length - 1 : frame % this.frames.length;
  }
  draw(ctx, x, y, width, height, flip) {
    this.frames[this.index].draw(ctx, x, y, width, height, flip);
  }
}
