import { WIDTH, HEIGHT } from '../config.js';

export const DEFAULT_BINDS = {
  left: ['KeyD', 'ArrowLeft'],
  down: ['KeyF', 'ArrowDown'],
  up: ['KeyJ', 'ArrowUp'],
  right: ['KeyK', 'ArrowRight']
};

const ACTIONS = {
  uiLeft: ['ArrowLeft', 'KeyA'],
  uiDown: ['ArrowDown', 'KeyS'],
  uiUp: ['ArrowUp', 'KeyW'],
  uiRight: ['ArrowRight', 'KeyD'],
  accept: ['Enter', 'NumpadEnter', 'Space', 'KeyZ'],
  back: ['Escape', 'Backspace', 'KeyX'],
  pause: ['Enter', 'Escape', 'KeyP'],
  reset: ['KeyR'],
  volumeUp: ['Equal', 'NumpadAdd'],
  volumeDown: ['Minus', 'NumpadSubtract'],
  mute: ['Digit0', 'Numpad0']
};

export const DIRECTIONS = ['left', 'down', 'up', 'right'];

const SWIPE_DISTANCE = 60;

class InputManager {
  constructor() {
    this.binds = structuredClone(DEFAULT_BINDS);
    this.held = new Set();
    this.pressed = new Set();
    this.queue = [];
    this.pointers = new Map();
    this.taps = [];
    this.swipe = null;
    this.drag = 0;
    this.wheel = 0;
    this.lastKey = null;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.zones = false;
    this.zoneFilter = null;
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

  direction(code) {
    return DIRECTIONS.findIndex((name) => this.binds[name].includes(code));
  }

  keyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Backspace', 'Tab'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    this.touch = false;
    this.lastKey = event.code;
    this.held.add(event.code);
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
    const rect = this.canvas.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * WIDTH, y: ((event.clientY - rect.top) / rect.height) * HEIGHT };
  }

  zoneOf(x) {
    const width = this.canvas.parentElement.clientWidth;
    return Math.max(0, Math.min(3, Math.floor((x / width) * 4)));
  }

  pointerDown(event) {
    const point = this.locate(event);
    this.touch = event.pointerType !== 'mouse';
    const pointer = { start: point, last: point, moved: false, zone: -1, key: `pointer${event.pointerId}` };
    if (this.zones && this.touch && !this.zoneFilter?.(point)) {
      pointer.zone = this.zoneOf(event.clientX);
      this.queue.push({ direction: pointer.zone, key: pointer.key, down: true, time: event.timeStamp });
    }
    this.pointers.set(event.pointerId, pointer);
  }

  pointerMove(event) {
    const pointer = this.pointers.get(event.pointerId);
    if (!pointer) return;
    const point = this.locate(event);
    if (pointer.zone >= 0) {
      const zone = this.zoneOf(event.clientX);
      if (zone !== pointer.zone) {
        this.queue.push({ direction: pointer.zone, key: pointer.key, down: false, time: event.timeStamp });
        this.queue.push({ direction: zone, key: pointer.key, down: true, time: event.timeStamp });
        pointer.zone = zone;
      }
      return;
    }
    const dx = point.x - pointer.start.x;
    const dy = point.y - pointer.start.y;
    if (!pointer.moved && Math.hypot(dx, dy) > SWIPE_DISTANCE) {
      pointer.moved = true;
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
    if (pointer.zone >= 0) {
      this.queue.push({ direction: pointer.zone, key: pointer.key, down: false, time: event.timeStamp });
    } else if (!pointer.moved && !cancelled) {
      this.taps.push(this.locate(event));
    }
  }

  justPressed(action) {
    return ACTIONS[action].some((code) => this.pressed.has(code));
  }

  isHeld(action) {
    return ACTIONS[action].some((code) => this.held.has(code));
  }

  tapped(sprite) {
    return this.taps.some((point) => sprite.overlaps(point));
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
    this.taps.length = 0;
    this.swipe = null;
    this.drag = 0;
    this.wheel = 0;
    this.lastKey = null;
  }
}

export const Input = new InputManager();
