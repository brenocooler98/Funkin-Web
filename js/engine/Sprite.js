import { HEIGHT, WIDTH } from '../config.js';
import { AnimateAtlas } from './AnimateAtlas.js';
import { AnimationController } from './Animation.js';
import { Assets } from './Assets.js';
import { Frames } from './Frames.js';
import { multiply, rotate, scale, transformRect, translate } from './Matrix.js';
import { colorToTransform } from './Renderer.js';

export class Sprite {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
    this.width = 0;
    this.height = 0;
    this.frameWidth = 0;
    this.frameHeight = 0;
    this.scale = { x: 1, y: 1 };
    this.origin = { x: 0, y: 0 };
    this.offset = { x: 0, y: 0 };
    this.scroll = { x: 1, y: 1 };
    this.velocity = { x: 0, y: 0 };
    this.acceleration = { x: 0, y: 0 };
    this.angle = 0;
    this.alpha = 1;
    this.flipX = false;
    this.flipY = false;
    this.visible = true;
    this.alive = true;
    this.active = true;
    this.smooth = true;
    this.blend = null;
    this.zIndex = 0;
    this.stageMatrix = false;
    this.solid = null;
    this.sheet = null;
    this.atlas = null;
    this.staticFrame = 0;
    this.tint = null;
    this.screenEffect = null;
    this.colorValue = 0xffffff;
    this.animation = new AnimationController(this);
  }

  static from(imageKey, x = 0, y = 0) {
    return new Sprite(x, y).setImage(imageKey);
  }

  static solid(width, height, color, x = 0, y = 0) {
    const sprite = new Sprite(x, y);
    sprite.solid = { width, height };
    sprite.color = color;
    sprite.refreshFrame();
    sprite.updateHitbox();
    return sprite;
  }

  setImage(path) {
    const sheet = Assets.get(`frames:${path}`);
    if (sheet) return this.setSheet(sheet);
    const image = Assets.get(path);
    if (image) this.setSheet(Frames.grid(image));
    return this;
  }

  setSheet(sheet) {
    this.sheet = sheet;
    this.refreshFrame();
    this.updateHitbox();
    return this;
  }

  setAtlas(atlas) {
    this.atlas = atlas;
    this.refreshFrame();
    this.updateHitbox();
    return this;
  }

  setAtlasFolder(folder) {
    const atlas = Assets.get(`atlas:${folder}`);
    return atlas instanceof AnimateAtlas ? this.setAtlas(atlas) : this;
  }

  get color() {
    return this.colorValue;
  }

  set color(value) {
    this.colorValue = value;
    this.tint = colorToTransform(value);
  }

  get frameData() {
    const animation = this.animation.current;
    const sheet = animation?.sheet ?? this.sheet;
    if (!sheet) return null;
    return { image: sheet.image, frame: sheet.frames[animation ? this.animation.frameIndex : this.staticFrame] };
  }

  get timeline() {
    const animation = this.animation.current;
    if (animation) return animation.timeline;
    return this.atlas?.timeline ?? null;
  }

  refreshFrame() {
    if (this.solid) {
      this.frameWidth = this.solid.width;
      this.frameHeight = this.solid.height;
      return;
    }
    const timeline = this.timeline;
    if (timeline) {
      const bounds = timeline.bounds;
      const stage = this.stageMatrix ? timeline.atlas.matrix : null;
      this.frameWidth = bounds.w * (stage ? stage[0] : 1);
      this.frameHeight = bounds.h * (stage ? stage[3] : 1);
      return;
    }
    const data = this.frameData;
    if (!data?.frame) return;
    this.frameWidth = data.frame.width;
    this.frameHeight = data.frame.height;
  }

  updateHitbox() {
    this.width = Math.abs(this.scale.x) * this.frameWidth;
    this.height = Math.abs(this.scale.y) * this.frameHeight;
    this.offset.x = -0.5 * (this.width - this.frameWidth);
    this.offset.y = -0.5 * (this.height - this.frameHeight);
    this.centerOrigin();
  }

  centerOrigin() {
    this.origin.x = this.frameWidth * 0.5;
    this.origin.y = this.frameHeight * 0.5;
  }

  centerOffsets() {
    this.offset.x = (this.frameWidth - this.width) * 0.5;
    this.offset.y = (this.frameHeight - this.height) * 0.5;
  }

  setScale(x, y = x) {
    this.scale.x = x;
    this.scale.y = y;
    return this;
  }

  setGraphicSize(width = 0, height = 0) {
    const x = width / this.frameWidth;
    const y = height / this.frameHeight;
    this.scale.x = width > 0 ? x : y;
    this.scale.y = height > 0 ? y : x;
    return this;
  }

  setScroll(x, y = x) {
    this.scroll.x = x;
    this.scroll.y = y;
    return this;
  }

  screenCenter(axis = 'XY') {
    if (axis.includes('X')) this.x = (WIDTH - this.width) / 2;
    if (axis.includes('Y')) this.y = (HEIGHT - this.height) / 2;
    return this;
  }

  overlaps(point) {
    return this.visible && point.x >= this.x && point.y >= this.y && point.x <= this.x + this.width && point.y <= this.y + this.height;
  }

  kill() {
    this.alive = false;
    this.visible = false;
  }

  revive() {
    this.alive = true;
    this.visible = true;
  }

  update(elapsed) {
    this.animation.update(elapsed);
    const { velocity, acceleration } = this;
    if (velocity.x || acceleration.x) {
      const delta = acceleration.x * elapsed * 0.5;
      velocity.x += delta;
      this.x += velocity.x * elapsed;
      velocity.x += delta;
    }
    if (velocity.y || acceleration.y) {
      const delta = acceleration.y * elapsed * 0.5;
      velocity.y += delta;
      this.y += velocity.y * elapsed;
      velocity.y += delta;
    }
  }

  screenPosition(camera) {
    return { x: this.x - camera.scroll.x * this.scroll.x, y: this.y - camera.scroll.y * this.scroll.y };
  }

  matrix(camera) {
    const position = this.screenPosition(camera);
    let matrix = translate(camera.matrix, position.x + this.origin.x - this.offset.x, position.y + this.origin.y - this.offset.y);
    if (this.angle) matrix = rotate(matrix, this.angle);
    matrix = scale(matrix, this.scale.x, this.scale.y);
    return translate(matrix, -this.origin.x, -this.origin.y);
  }

  draw(renderer, camera) {
    if (!this.visible || this.alpha <= 0) return;
    if (this.screenEffect && renderer.filter) this.screenEffect(renderer, camera, (mask) => this.paint(renderer, camera, mask));
    else this.paint(renderer, camera);
  }

  paint(renderer, camera, mask = null) {
    let matrix = this.matrix(camera);
    if (this.solid) {
      renderer.rect(matrix, this.solid.width, this.solid.height, this.colorValue, this.alpha, this.blend);
      return;
    }
    const animation = this.animation.current;
    const flipX = this.flipX !== (animation?.flipX ?? false);
    const flipY = this.flipY !== (animation?.flipY ?? false);
    const timeline = this.timeline;
    if (timeline) {
      if (mask) return;
      const bounds = timeline.bounds;
      if (this.stageMatrix) {
        const stage = timeline.atlas.matrix;
        matrix = translate(matrix, bounds.x * stage[0], bounds.y * stage[3]);
        matrix = multiply(matrix, stage);
      }
      if (flipY) matrix = scale(translate(matrix, 0, bounds.h), 1, -1);
      if (flipX) matrix = scale(translate(matrix, bounds.w, 0), -1, 1);
      matrix = translate(matrix, -bounds.x, -bounds.y);
      timeline.draw(renderer, this.animation.frameIndex, matrix, this.alpha, this.blend, this.smooth, this.tint);
      return;
    }
    const data = this.frameData;
    if (!data?.frame) return;
    const { image, frame } = data;
    if (flipX) matrix = scale(translate(matrix, frame.width, 0), -1, 1);
    if (flipY) matrix = scale(translate(matrix, 0, frame.height), 1, -1);
    matrix = translate(matrix, frame.offsetX, frame.offsetY);
    if (frame.rotated) matrix = multiply(matrix, [0, -1, 1, 0, 0, frame.w]);
    if (!this.isOnScreen(matrix, frame)) return;
    if (mask) {
      const across = mask.width / image.width;
      const down = mask.height / image.height;
      renderer.draw(mask, frame.x * across, frame.y * down, frame.w * across, frame.h * down, scale(matrix, 1 / across, 1 / down), 1, null, false);
      return;
    }
    renderer.draw(image, frame.x, frame.y, frame.w, frame.h, matrix, this.alpha, this.blend, this.smooth, this.tint);
  }

  isOnScreen(matrix, frame) {
    const bounds = transformRect({ x: 0, y: 0, w: frame.w, h: frame.h }, matrix);
    return bounds.x < WIDTH && bounds.y < HEIGHT && bounds.x + bounds.w > 0 && bounds.y + bounds.h > 0;
  }
}

export class Group {
  constructor() {
    this.members = [];
    this.visible = true;
    this.zIndex = 0;
  }

  add(member) {
    this.members.push(member);
    return member;
  }

  remove(member) {
    const index = this.members.indexOf(member);
    if (index >= 0) this.members.splice(index, 1);
  }

  clear() {
    this.members.length = 0;
  }

  sort() {
    this.members = this.members
      .map((member, index) => ({ member, index }))
      .sort((a, b) => a.member.zIndex - b.member.zIndex || a.index - b.index)
      .map((entry) => entry.member);
  }

  update(elapsed) {
    for (const member of this.members.slice()) {
      if (member.active !== false) member.update?.(elapsed);
    }
  }

  draw(renderer, camera) {
    if (!this.visible) return;
    for (const member of this.members) member.draw(renderer, member.camera ?? camera);
  }
}

export function imagesOf(members) {
  const images = new Set();
  for (const { sheet, atlas, animation } of members) {
    const entries = [...(animation?.map.values() ?? [])].filter(({ name }) => !/death/i.test(name));
    const sources = entries.length ? entries : [{ sheet, atlas }];
    for (const source of sources) {
      if (source.sheet?.image) images.add(source.sheet.image);
      if (source.atlas) for (const image of source.atlas.images) images.add(image);
    }
  }
  return images;
}
