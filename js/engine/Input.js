import { HEIGHT, WIDTH } from '../config.js';
import { Display } from './Display.js';

export const DEFAULT_BINDS = {
  left: ['KeyD', 'ArrowLeft'],
  down: ['KeyF', 'ArrowDown'],
  up: ['KeyJ', 'ArrowUp'],
  right: ['KeyK', 'ArrowRight'],
  uiLeft: ['KeyA', 'ArrowLeft'],
  uiDown: ['KeyS', 'ArrowDown'],
  uiUp: ['KeyW', 'ArrowUp'],
  uiRight: ['KeyD', 'ArrowRight'],
  accept: ['KeyZ', 'Space'],
  back: ['KeyX', 'Backspace'],
  pause: ['KeyP', null],
  reset: ['KeyR', null],
  fullscreen: ['F11', null],
  volumeUp: ['Equal', 'NumpadAdd'],
  volumeDown: ['Minus', 'NumpadSubtract'],
  mute: ['Digit0', 'Numpad0'],
  debugDisplay: ['F3', null],
  freeplayLeft: ['KeyQ', null],
  freeplayRight: ['KeyE', null],
  freeplayFavorite: ['KeyF', null],
  freeplayTop: ['Home', null],
  freeplayBottom: ['End', null],
  freeplayCharSelect: ['Tab', null]
};

const FIXED_BINDS = {
  accept: ['Enter', 'NumpadEnter'],
  back: ['Escape'],
  pause: ['Enter', 'Escape']
};

export const DIRECTIONS = ['left', 'down', 'up', 'right'];

const SWIPE_DISTANCE = 60;

class InputManager {
  constructor() {
    this.binds = structuredClone(DEFAULT_BINDS);
    this.held = new Set();
    this.pressed = new Set();
    this.queue = [];
    this.presses = [];
    this.pointers = new Map();
    this.taps = [];
    this.swipe = null;
    this.swipeStart = null;
    this.drag = 0;
    this.wheel = 0;
    this.lastKey = null;
    this.captured = false;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.zones = false;
    this.zoneFilter = null;
    this.zoneAreas = null;
    this.canvas = null;
  }

  attach(canvas) {
    this.canvas = canvas;
    addEventListener('keydown', (event) => this.keyDown(event));
    addEventListener('keyup', (event) => this.keyUp(event));
    addEventListener('blur', () => this.releaseAll());
    const stage = canvas.parentElement;
    stage.addEventListener('pointerdown', (event) => this.pointerDown(event));
    addEventListener('pointermove', (event) => this.pointerMove(event));
    addEventListener('pointerup', (event) => this.pointerUp(event));
    addEventListener('pointercancel', (event) => this.pointerUp(event, true));
    addEventListener('wheel', (event) => {
      this.wheel += Math.sign(event.deltaY);
    }, { passive: true });
    addEventListener('contextmenu', (event) => event.preventDefault());
  }

  isBound(code) {
    return Object.values(this.binds).some((keys) => keys.includes(code));
  }

  direction(code) {
    return DIRECTIONS.findIndex((name) => this.binds[name].includes(code));
  }

  keyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Backspace', 'Tab'].includes(event.code) || (/^F\d+$/.test(event.code) && this.isBound(event.code))) event.preventDefault();
    if (event.repeat) return;
    this.touch = false;
    this.lastKey = event.code;
    this.held.add(event.code);
    this.presses.push({ time: event.timeStamp, point: null });
    this.pressed.add(event.code);
    const direction = this.direction(event.code);
    if (direction >= 0) this.queue.push({ direction, key: event.code, down: true, time: event.timeStamp });
  }

  keyUp(event) {
    this.held.delete(event.code);
    const direction = this.direction(event.code);
    if (direction >= 0) this.queue.push({ direction, key: event.code, down: false, time: event.timeStamp });
  }

  releaseAll() {
    const time = performance.now();
    for (const code of this.held) {
      const direction = this.direction(code);
      if (direction >= 0) this.queue.push({ direction, key: code, down: false, time });
    }
    for (const pointer of this.pointers.values()) {
      if (pointer.zone >= 0) this.queue.push({ direction: pointer.zone, key: pointer.key, down: false, time });
    }
    this.held.clear();
    this.pointers.clear();
  }

  locate(event) {
    const point = Display.locate(event);
    const { offsetLeft, offsetTop, clientWidth, clientHeight } = this.canvas;
    return { x: ((point.x - offsetLeft) / clientWidth) * WIDTH, y: ((point.y - offsetTop) / clientHeight) * HEIGHT };
  }

  zoneOf(event) {
    if (this.zoneAreas) {
      const point = this.locate(event);
      return this.zoneAreas.findIndex(({ x, y, width, height }) => point.x >= x && point.x < x + width && point.y >= y && point.y < y + height);
    }
    return Math.max(0, Math.min(3, Math.floor((Display.locate(event).x / Display.width) * 4)));
  }

  enterZone(pointer, zone, time) {
    if (zone === pointer.zone) return;
    if (pointer.zone >= 0) this.queue.push({ direction: pointer.zone, key: pointer.key, down: false, time });
    if (zone >= 0) this.queue.push({ direction: zone, key: pointer.key, down: true, time });
    pointer.zone = zone;
  }

  pointerDown(event) {
    const point = this.locate(event);
    this.touch = event.pointerType !== 'mouse';
    this.presses.push({ time: event.timeStamp, point });
    const pointer = { start: point, last: point, current: point, time: event.timeStamp, moved: false, consumed: false, zoned: false, zone: -1, key: `pointer${event.pointerId}` };
    if (this.zones && this.touch && !this.zoneFilter?.(point)) {
      pointer.zoned = true;
      this.enterZone(pointer, this.zoneOf(event), event.timeStamp);
    }
    this.pointers.set(event.pointerId, pointer);
  }

  pointerMove(event) {
    const pointer = this.pointers.get(event.pointerId);
    if (!pointer) return;
    const point = this.locate(event);
    pointer.current = point;
    if (pointer.zoned) {
      this.enterZone(pointer, this.zoneOf(event), event.timeStamp);
      return;
    }
    const dx = point.x - pointer.start.x;
    const dy = point.y - pointer.start.y;
    if (!pointer.moved && Math.hypot(dx, dy) > SWIPE_DISTANCE) {
      pointer.moved = true;
      if (pointer.consumed) return;
      this.swipeStart = pointer.start;
      this.swipe = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    } else if (pointer.moved) {
      const distance = point.y - pointer.last.y;
      if (Math.abs(distance) > 90) {
        this.drag += distance > 0 ? -1 : 1;
        pointer.last = point;
      }
      return;
    }
    if (pointer.moved) pointer.last = point;
  }

  pointerUp(event, cancelled = false) {
    const pointer = this.pointers.get(event.pointerId);
    if (!pointer) return;
    this.pointers.delete(event.pointerId);
    if (pointer.zoned) {
      this.enterZone(pointer, -1, event.timeStamp);
    } else if (!pointer.moved && !pointer.consumed && !cancelled) {
      this.taps.push(this.locate(event));
    }
  }

  codes(action) {
    return [...this.binds[action], ...(FIXED_BINDS[action] ?? [])];
  }

  justPressed(action) {
    return this.codes(action).some((code) => this.pressed.has(code));
  }

  isHeld(action) {
    return this.codes(action).some((code) => this.held.has(code));
  }

  tapped(sprite) {
    return this.taps.some((point) => sprite.overlaps(point));
  }

  isTouching(sprite) {
    for (const pointer of this.pointers.values()) {
      if (sprite.overlaps(pointer.start) && sprite.overlaps(pointer.current)) return true;
    }
    return false;
  }

  longPress(duration, accepts) {
    const now = performance.now();
    for (const pointer of this.pointers.values()) {
      if (pointer.moved || pointer.consumed || now - pointer.time < duration || !accepts(pointer.start)) continue;
      pointer.consumed = true;
      return true;
    }
    return false;
  }

  zoneHeld(index) {
    for (const pointer of this.pointers.values()) {
      if (pointer.zone === index) return true;
    }
    return false;
  }

  vertical() {
    let amount = 0;
    if (this.justPressed('uiUp')) amount -= 1;
    if (this.justPressed('uiDown')) amount += 1;
    if (this.swipe === 'up') amount += 1;
    if (this.swipe === 'down') amount -= 1;
    return amount + this.drag + Math.sign(this.wheel);
  }

  horizontal() {
    let amount = 0;
    if (this.justPressed('uiLeft') || this.swipe === 'left') amount -= 1;
    if (this.justPressed('uiRight') || this.swipe === 'right') amount += 1;
    return amount;
  }

  flush() {
    this.pressed.clear();
    this.queue.length = 0;
    this.presses.length = 0;
    this.taps.length = 0;
    this.swipe = null;
    this.drag = 0;
    this.wheel = 0;
    this.lastKey = null;
  }
}

export const Input = new InputManager();
