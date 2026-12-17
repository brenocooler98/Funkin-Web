import { HEIGHT, WIDTH } from '../config.js';
import { Effects } from './Effects.js';
import { FILTERS } from './Filters.js';
import { IDENTITY, translate } from './Matrix.js';
import { Native } from './Native.js';
import { NEUTRAL, paintRaster, placeRaster, RASTER_LIMIT } from './Renderer.js';
import { FRAGMENTS, VERTEX } from './Shaders.js';

const SLOTS = 8;
const INSTANCE_SIZE = 52;
const COMMAND_WORDS = 25;
const PLANE_WORD = 13;
const FIRST_BACKDROP = 4;
const LAST_BACKDROP = 8;
const ERASE = 9;
const FIRST_FILTER = 16;
const SCREEN = { x: 0, y: 0, w: WIDTH, h: HEIGHT };
const BLENDS = { add: 1, multiply: 2, screen: 3, overlay: 4, darken: 5, lighten: 6, hardlight: 7, difference: 8 };
const ATTRIBUTES = [[4, 0], [2, 16], [4, 24], [4, 40, true], [4, 44, true]];
const OPEN_PLANES = new Float32Array([0, 0, 1e6, 0, 0, 1e6, 0, 0, 1e6, 0, 0, 1e6]);

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

function hasGraphicsCard() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !SOFTWARE.test(name);
}

export class GpuRenderer {
  static create(canvas, forced) {
    if (!forced && !hasGraphicsCard()) return null;
    const context = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    return context ? new GpuRenderer(canvas, context) : null;
  }

  constructor(canvas, gl) {
    this.canvas = canvas;
    this.gl = gl;
    this.api = Native.api;
    this.pixelScale = 1;
    this.frame = 0;
    this.lastCollect = 0;
    this.depth = 0;
    this.clips = [];
    this.filters = [];
    this.lost = false;
    this.setup();
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.lost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.setup();
    });
    this.api.begin();
  }

  setup() {
    const { gl } = this;
    this.ids = new WeakMap();
    this.entries = new Map();
    this.free = [];
    this.nextId = 1;
    this.trash = [];
    this.rasters = new Map();
    this.layers = [];
    this.backdrops = {};
    this.maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.buffer = gl.createBuffer();
    this.bound = new Array(SLOTS).fill(null);
    this.vertexArray = gl.createVertexArray();
    gl.bindVertexArray(this.vertexArray);
    for (let index = 0; index < 6; index++) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribDivisor(index, 1);
    }
    this.filterPrograms = new Map();
    this.blank = this.createTexture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.programs = FRAGMENTS.map((fragment) => this.compile(fragment));
    gl.enable(gl.BLEND);
    gl.disable(gl.DITHER);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }

  link(fragment) {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) || 'Shader error');
    return program;
  }

  compile(fragment) {
    const { gl } = this;
    const program = this.link(fragment);
    const locate = (name) => gl.getUniformLocation(program, name);
    const entry = { program, effects: locate('u_effects'), scale: locate('u_scale'), planes: locate('u_planes'), mode: locate('u_mode'), version: -1 };
    gl.useProgram(program);
    gl.uniform1iv(locate('u_textures'), Array.from({ length: SLOTS }, (_, index) => index));
    const backdrop = locate('u_backdrop');
    if (backdrop) gl.uniform1i(backdrop, SLOTS);
    return entry;
  }

  resize(width, height) {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.dropTargets();
      this.dropRasters();
    }
    this.pixelScale = width / WIDTH;
  }

  dropTargets() {
    for (const layer of this.layers) {
      this.gl.deleteFramebuffer(layer.framebuffer);
      this.remove(layer.id);
    }
    for (const texture of Object.values(this.backdrops)) this.gl.deleteTexture(texture);
    this.layers = [];
    this.backdrops = {};
  }

  dropRasters() {
    for (const { id } of this.rasters.values()) this.remove(id);
    this.rasters.clear();
  }

  register(texture) {
    const id = this.free.pop() ?? this.nextId++;
    this.entries.set(id, { texture, frame: this.frame, pinned: false, image: null });
    return id;
  }

  remove(id) {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    if (entry.image) this.ids.delete(entry.image);
    this.trash.push({ id, texture: entry.texture });
  }

  createTexture() {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    this.bound[0] = texture;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  upload(image) {
    const { gl } = this;
    if (!image.width || !image.height) return 0;
    const scale = Math.min(1, this.maxSize / Math.max(image.width, image.height));
    const texture = this.createTexture();
    let source = image;
    if (scale < 1) {
      source = document.createElement('canvas');
      source.width = Math.floor(image.width * scale);
      source.height = Math.floor(image.height * scale);
      source.getContext('2d').drawImage(image, 0, 0, source.width, source.height);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    const id = this.register(texture);
    this.api.texture(id, scale);
    return id;
  }

  textureOf(image) {
    let id = this.ids.get(image);
    if (!id) {
      id = this.upload(image);
      if (!id) return 0;
      this.ids.set(image, id);
      this.entries.get(id).image = image;
    }
    this.entries.get(id).frame = this.frame;
    return id;
  }

  warm(images) {
    if (this.lost) return;
    for (const image of images) this.textureOf(image.source ?? image);
  }

  collect() {
    for (const [id, entry] of this.entries) {
      if (entry.image && entry.frame < this.lastCollect) this.remove(id);
    }
    this.lastCollect = this.frame;
  }

  begin() {
    this.frame++;
    this.depth = 0;
    this.clips.length = 0;
    this.filters.length = 0;
    this.api.begin();
  }

  fill(color, alpha) {
    if (alpha > 0) this.rect(IDENTITY, WIDTH, HEIGHT, color, alpha);
  }

  rect([a, b, c, d, x, y], width, height, color, alpha = 1, blend = null) {
    this.api.rect(width, height, a, b, c, d, x, y, color, Math.min(1, alpha), BLENDS[blend] ?? 0);
  }

  draw(image, sx, sy, sw, sh, matrix, alpha = 1, blend = null, smooth = true, color = null) {
    if (!image || sw <= 0 || sh <= 0) return;
    const tint = color ?? NEUTRAL;
    const total = alpha * tint.a;
    if (total <= 0.002) return;
    const texture = this.textureOf(image.source ?? image);
    if (texture) this.quad(texture, sx, sy, sw, sh, matrix, total, BLENDS[blend] ?? 0, smooth, image.effect ?? 0, tint);
  }

  quad(texture, sx, sy, sw, sh, [a, b, c, d, x, y], alpha, blend, smooth, effect, { r, g, b: blue, ro, go, bo }) {
    this.api.draw(texture, sx, sy, sw, sh, a, b, c, d, x, y, Math.min(1, alpha), blend, smooth ? 1 : 0, effect, r, g, blue, ro, go, bo);
  }

  lines(color, width, alpha, points, dx, dy) {
    const length = Math.hypot(dx, dy);
    const x = dx / length;
    const y = dy / length;
    for (const point of points) this.api.rect(length, width, x, y, -y, x, point.x + (y * width) / 2, point.y - (x * width) / 2, color, alpha, 0);
  }

  clip(matrix, points, callback) {
    const placed = points.flatMap(([x, y]) => translate(matrix, x, y).slice(4));
    this.clips.push(placed);
    this.api.clip(...placed);
    callback();
    this.clips.pop();
    const previous = this.clips[this.clips.length - 1];
    if (previous) this.api.clip(...previous);
    else this.api.unclip();
  }

  raster(key, measure, matrix, alpha, blend, paint) {
    let raster = this.rasters.get(key);
    if (raster) {
      this.rasters.delete(key);
    } else {
      raster = paintRaster(measure(), this.pixelScale, paint);
      raster.id = this.upload(raster.canvas);
      if (!raster.id) return;
      if (this.rasters.size >= RASTER_LIMIT) {
        const [oldest, { id }] = this.rasters.entries().next().value;
        this.rasters.delete(oldest);
        this.remove(id);
      }
    }
    this.rasters.set(key, raster);
    const { id, canvas } = raster;
    this.quad(id, 0, 0, canvas.width, canvas.height, placeRaster(raster, matrix, this.pixelScale), alpha, BLENDS[blend] ?? 0, true, 0, NEUTRAL);
  }

  drawVideo(element, matrix, alpha = 1) {
    const { gl } = this;
    const { videoWidth, videoHeight } = element;
    let id = this.ids.get(element);
    if (!id) {
      id = this.register(this.createTexture());
      this.api.texture(id, 1);
      this.ids.set(element, id);
      this.entries.get(id).image = element;
    }
    const entry = this.entries.get(id);
    entry.frame = this.frame;
    if (entry.time !== element.currentTime) {
      entry.time = element.currentTime;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);
      this.bound[0] = entry.texture;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, element);
    }
    this.quad(id, 0, 0, videoWidth, videoHeight, matrix, alpha, 0, true, 0, NEUTRAL);
  }

  layerAt(index) {
    if (this.layers[index]) return this.layers[index];
    const { gl } = this;
    const texture = this.createTexture();
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, this.canvas.width, this.canvas.height);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const id = this.register(texture);
    this.api.texture(id, 1);
    this.layers[index] = { id, framebuffer };
    return this.layers[index];
  }

  pushLayer() {
    this.layerAt(this.depth++);
    this.api.push_layer();
  }

  popLayer(operation = 'source-over', alpha = 1) {
    const { width, height } = this.canvas;
    this.api.pop_layer();
    const { id } = this.layers[--this.depth];
    this.quad(id, 0, height, width, -height, [WIDTH / width, 0, 0, HEIGHT / height, 0, 0], alpha, operation === 'destination-in' ? ERASE : 0, false, 0, NEUTRAL);
  }

  filter(type, uniforms, paint, { x, y, w, h } = SCREEN, paintMask = null) {
    if (w <= 0 || h <= 0) return;
    this.pushLayer();
    paint();
    let mask = 0;
    if (paintMask) {
      this.pushLayer();
      paintMask();
      this.api.pop_layer();
      mask = this.layers[--this.depth].id;
    }
    this.api.pop_layer();
    const { id } = this.layers[--this.depth];
    this.filters.push({ type, uniforms, mask });
    this.quad(id, 0, 0, w, h, [1, 0, 0, 1, x, y], 1, FIRST_FILTER + this.filters.length - 1, false, 0, NEUTRAL);
  }

  programOf(type) {
    let entry = this.filterPrograms.get(type);
    if (!entry) {
      entry = { program: this.link(FILTERS[type]), locations: {} };
      this.filterPrograms.set(type, entry);
      this.gl.useProgram(entry.program);
      this.gl.uniform1i(this.gl.getUniformLocation(entry.program, 'u_layer'), 0);
      this.gl.uniform1i(this.gl.getUniformLocation(entry.program, 'u_mask'), SLOTS);
    }
    return entry;
  }

  useFilter({ type, uniforms, mask }) {
    const { gl } = this;
    const { program, locations } = this.programOf(type);
    gl.useProgram(program);
    for (const [name, value] of Object.entries(uniforms)) {
      locations[name] ??= gl.getUniformLocation(program, name);
      const list = [value].flat();
      if (list.length > 4) gl.uniform4fv(locations[name], list);
      else gl[`uniform${list.length}fv`](locations[name], list);
    }
    gl.activeTexture(gl.TEXTURE0 + SLOTS);
    gl.bindTexture(gl.TEXTURE_2D, this.entries.get(mask)?.texture ?? this.blank);
  }

  setBlend(blend) {
    const { gl } = this;
    if (blend === 2) gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA);
    else if (blend === 3) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    else if (blend === ERASE) gl.blendFunc(gl.ZERO, gl.SRC_ALPHA);
    else if (blend >= FIRST_BACKDROP) gl.blendFunc(gl.ONE, gl.ZERO);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  use(entry, planes) {
    const { gl } = this;
    gl.useProgram(entry.program);
    gl.uniform1f(entry.scale, this.pixelScale);
    if (entry.planes) gl.uniform3fv(entry.planes, planes);
    if (entry.version === Effects.version) return;
    entry.version = Effects.version;
    gl.uniform4fv(entry.effects, Effects.rows);
  }

  copyBackdrop(depth) {
    const { gl } = this;
    const { width, height } = this.canvas;
    const format = depth ? gl.RGBA8 : gl.RGB8;
    gl.activeTexture(gl.TEXTURE0 + SLOTS);
    if (!this.backdrops[format]) {
      this.backdrops[format] = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.backdrops[format]);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.backdrops[format]);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
  }

  bindTextures(words, at, used) {
    const { gl } = this;
    for (let slot = 0; slot < used; slot++) {
      const texture = this.entries.get(words[at + slot])?.texture ?? null;
      if (this.bound[slot] === texture) continue;
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      this.bound[slot] = texture;
    }
  }

  release(texture) {
    const { gl } = this;
    for (let slot = 0; slot < SLOTS; slot++) {
      if (this.bound[slot] !== texture) continue;
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, null);
      this.bound[slot] = null;
    }
  }

  point(first) {
    const { gl } = this;
    const base = first * INSTANCE_SIZE;
    ATTRIBUTES.forEach(([size, offset, bytes], index) => gl.vertexAttribPointer(index, size, bytes ? gl.UNSIGNED_BYTE : gl.FLOAT, Boolean(bytes), INSTANCE_SIZE, base + offset));
    gl.vertexAttribIPointer(5, 1, gl.UNSIGNED_INT, INSTANCE_SIZE, base + 48);
  }

  end() {
    if (this.lost) return;
    const { gl, api } = this;
    const { buffer } = Native.memory;
    const words = new Uint32Array(buffer, api.commands(), api.command_count() * COMMAND_WORDS);
    const floats = new Float32Array(buffer, api.commands(), words.length);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buffer, api.instances(), api.instance_count() * INSTANCE_SIZE), gl.STREAM_DRAW);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    let depth = 0;
    let current = null;
    let blending = -1;
    let planes = OPEN_PLANES;
    let clipped = false;
    for (let at = 0; at < words.length; at += COMMAND_WORDS) {
      const kind = words[at];
      if (kind === 0) {
        const blend = words[at + 3];
        const complex = blend >= FIRST_BACKDROP && blend <= LAST_BACKDROP;
        if (complex) this.copyBackdrop(depth);
        this.bindTextures(words, at + 5, words[at + 4]);
        if (blend >= FIRST_FILTER) {
          this.useFilter(this.filters[blend - FIRST_FILTER]);
          current = null;
        }
        const program = blend >= FIRST_FILTER ? null : this.programs[complex ? 2 : clipped ? 1 : 0];
        if (program !== current) {
          current = program;
          this.use(program, planes);
        }
        if (complex) gl.uniform1i(program.mode, blend);
        if (blend !== blending) {
          blending = blend;
          this.setBlend(blend);
        }
        this.point(words[at + 1]);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, words[at + 2]);
      } else if (kind === 1) {
        const layer = this.layers[depth++];
        this.release(this.entries.get(layer.id).texture);
        gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      } else if (kind === 2) {
        depth--;
        gl.bindFramebuffer(gl.FRAMEBUFFER, depth ? this.layers[depth - 1].framebuffer : null);
      } else {
        planes = floats.subarray(at + PLANE_WORD, at + COMMAND_WORDS);
        clipped = planes[2] < OPEN_PLANES[2];
        current = null;
      }
    }
    for (const { id, texture } of this.trash) {
      gl.deleteTexture(texture);
      for (let slot = 0; slot < SLOTS; slot++) if (this.bound[slot] === texture) this.bound[slot] = null;
      this.free.push(id);
    }
    this.trash.length = 0;
  }
}
