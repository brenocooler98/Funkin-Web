import { transformRect, translate } from './Matrix.js';
import { HEIGHT, WIDTH } from '../config.js';

const HEADER = `#version 300 es
precision highp float;
precision highp int;
in vec2 v_position;
uniform sampler2D u_layer;
out vec4 color;

vec4 sampleLayer(vec2 point) {
  return textureLod(u_layer, vec2(point.x / ${WIDTH}.0, 1.0 - point.y / ${HEIGHT}.0), 0.0);
}
`;

const RAIN = `${HEADER}
uniform vec4 u_view;
uniform vec4 u_area;
uniform vec2 u_shift;
uniform vec3 u_color;
uniform float u_scale;
uniform float u_intensity;
uniform float u_time;

float rand(vec2 a) {
  return fract(sin(dot(mod(a, vec2(1000.0)), vec2(12.9898, 78.233))) * 43758.5453);
}

float rainDistance(vec2 p, float scale) {
  p *= 0.1;
  p.x += p.y * 0.1;
  p.y -= u_time * 500.0 / scale;
  p.y *= 0.03;
  float column = floor(p.x);
  p.y += mod(column, 2.0) * 0.5 + (rand(vec2(column)) - 0.5) * 0.3;
  vec2 index = vec2(column, floor(p.y));
  p -= index;
  p.x += (rand(index.yx) * 2.0 - 1.0) * 0.35;
  vec2 a = abs(p - 0.5);
  return rand(index) < mix(1.0, 0.1, u_intensity) ? 1.0 : max(a.x * 0.8, a.y * 0.5) - 0.1;
}

void main() {
  vec2 ratio = (v_position - u_area.xy) / u_area.zw;
  if (ratio.x < 0.0 || ratio.y < 0.0 || ratio.x > 1.0 || ratio.y > 1.0) discard;
  vec2 world = u_view.xy + ratio * u_view.zw;
  vec2 start = world;
  vec3 glow = vec3(0.0);
  float total = 0.0;
  float scales[4] = float[4](1.0, 1.8, 2.6, 4.8);
  for (int i = 0; i < 4; i++) {
    float scale = scales[i];
    float r = rainDistance(world * scale / u_scale + 500.0 * float(i), scale);
    if (r >= 0.0) continue;
    float v = (1.0 - exp(r * 5.0)) / scale * 2.0;
    world += vec2(v * 10.0, -v * 2.0) * u_scale;
    glow += vec3(0.1, 0.15, 0.2) * v;
    total += (1.0 - total) * 0.75;
  }
  color = sampleLayer(v_position + (world - start) * u_shift);
  color.rgb = mix(color.rgb + glow, u_color, 0.1 * total);
}`;

const RIM = `${HEADER}
uniform sampler2D u_mask;
uniform vec4 u_rows[3];
uniform vec3 u_color;
uniform vec2 u_offset;
uniform vec2 u_texel;
uniform vec2 u_threshold;

float luma(vec3 value) {
  return dot(value, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
  vec4 texel = sampleLayer(v_position);
  if (texel.a <= 0.0) discard;
  float center = luma(texel.rgb);
  float right = abs(luma(sampleLayer(v_position + vec2(u_texel.x, 0.0)).rgb) - center);
  float down = abs(luma(sampleLayer(v_position + vec2(0.0, u_texel.y)).rgb) - center);
  float diagonal = abs(luma(sampleLayer(v_position + u_texel).rgb) - center);
  float delta = max((right + down + diagonal * 0.7) / 2.7 * 2.0, 0.0001);
  float mask = textureLod(u_mask, vec2(v_position.x / ${WIDTH}.0, 1.0 - v_position.y / ${HEIGHT}.0), 0.0).b;
  float threshold = mask > 0.5 ? u_threshold.y : u_threshold.x;
  float intensity = smoothstep(threshold - delta, threshold + delta, center);
  vec4 source = vec4(texel.rgb / texel.a, 1.0);
  vec3 result = vec3(dot(u_rows[0], source), dot(u_rows[1], source), dot(u_rows[2], source));
  result += u_color * (1.0 - sampleLayer(v_position + u_offset).a) * intensity;
  color = vec4(clamp(result, 0.0, 1.0) * texel.a, texel.a);
}`;

const HUE = `${HEADER}
uniform float u_amount;

void main() {
  vec4 texel = sampleLayer(v_position);
  vec3 c = texel.rgb;
  vec4 k = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, k.wz), vec4(c.gb, k.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float hue = abs(q.z + (q.w - q.y) / (6.0 * d + 1.0e-10)) + u_amount;
  float saturation = d / (q.x + 1.0e-10);
  vec3 wheel = abs(fract(vec3(hue) + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  color = vec4(q.x * mix(vec3(1.0), clamp(wheel - 1.0, 0.0, 1.0), saturation), texel.a);
}`;

export const FILTERS = { rain: RAIN, rim: RIM, hue: HUE };

export function cameraView(camera) {
  const width = WIDTH / camera.zoom;
  const height = HEIGHT / camera.zoom;
  return [camera.scroll.x + (WIDTH - width) / 2, camera.scroll.y + (HEIGHT - height) / 2, width, height];
}

export function frameArea(sprite, camera) {
  const { frame } = sprite.frameData;
  const matrix = translate(sprite.matrix(camera), frame.offsetX, frame.offsetY);
  return transformRect({ x: 0, y: 0, w: frame.w, h: frame.h }, matrix);
}

export function spriteArea(sprite, camera, padding) {
  const { x, y, w, h } = transformRect({ x: 0, y: 0, w: sprite.frameWidth, h: sprite.frameHeight }, sprite.matrix(camera));
  const left = Math.max(0, x - padding);
  const top = Math.max(0, y - padding);
  return { x: left, y: top, w: Math.min(WIDTH, x + w + padding) - left, h: Math.min(HEIGHT, y + h + padding) - top };
}
