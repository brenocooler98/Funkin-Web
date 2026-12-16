import { EFFECT_LIMIT } from './Effects.js';

const SLOTS = 8;

export const VERTEX = `#version 300 es
layout(location = 0) in vec4 a_axes;
layout(location = 1) in vec2 a_origin;
layout(location = 2) in vec4 a_source;
layout(location = 3) in vec4 a_multiply;
layout(location = 4) in vec4 a_offset;
layout(location = 5) in uint a_info;
uniform vec4 u_effects[${EFFECT_LIMIT * 3}];
uniform float u_scale;
out vec2 v_position;
out vec2 v_pixel;
out vec2 v_edge;
flat out vec2 v_lengths;
flat out vec4 v_bounds;
flat out vec4 v_multiply;
flat out vec3 v_offset;
flat out vec4 v_red;
flat out vec4 v_green;
flat out vec4 v_blue;
flat out uint v_info;

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  v_lengths = vec2(length(a_axes.xy), length(a_axes.zw)) * u_scale;
  if ((a_info & 2048u) != 0u) {
    vec2 pad = 0.5 / max(v_lengths, vec2(0.001));
    corner = corner * (1.0 + 2.0 * pad) - pad;
  }
  v_edge = corner * v_lengths;
  v_pixel = a_source.xy + corner * a_source.zw;
  vec2 start = min(a_source.xy, a_source.xy + a_source.zw);
  vec2 end = max(a_source.xy, a_source.xy + a_source.zw);
  vec2 middle = (start + end) * 0.5;
  v_bounds = vec4(min(start + 0.5, middle), max(end - 0.5, middle));
  v_multiply = a_multiply;
  v_offset = a_offset.rgb;
  v_info = a_info;
  int effect = int(a_info >> 16u);
  v_red = v_green = v_blue = vec4(0.0);
  if (effect > 0) {
    int base = (effect - 1) * 3;
    v_red = u_effects[base];
    v_green = u_effects[base + 1];
    v_blue = u_effects[base + 2];
  }
  v_position = a_origin + a_axes.xy * corner.x + a_axes.zw * corner.y;
  gl_Position = vec4(v_position.x / 640.0 - 1.0, 1.0 - v_position.y / 360.0, 0.0, 1.0);
}`;

const samples = Array.from({ length: SLOTS }, (_, index) => `    case ${index}u: return textureLod(u_textures[${index}], point / vec2(textureSize(u_textures[${index}], 0)), 0.0);`).join('\n');

const fragment = ({ clip = false, backdrop = false }) => `#version 300 es
precision highp float;
precision highp int;
in vec2 v_position;
in vec2 v_pixel;
in vec2 v_edge;
flat in vec2 v_lengths;
flat in vec4 v_bounds;
flat in vec4 v_multiply;
flat in vec3 v_offset;
flat in vec4 v_red;
flat in vec4 v_green;
flat in vec4 v_blue;
flat in uint v_info;
uniform sampler2D u_textures[${SLOTS}];
${clip ? 'uniform vec3 u_planes[4];\nuniform float u_scale;' : ''}
${backdrop ? 'uniform sampler2D u_backdrop;\nuniform int u_mode;' : ''}
out vec4 color;

vec4 fetchTexel(vec2 point) {
  switch (v_info & 255u) {
${samples}
  }
  return vec4(0.0);
}

${backdrop ? `vec3 mixColors(vec3 under, vec3 over) {
  if (u_mode == 5) return min(under, over);
  if (u_mode == 6) return max(under, over);
  if (u_mode == 8) return abs(under - over);
  vec3 pivot = u_mode == 4 ? under : over;
  vec3 low = 2.0 * under * over;
  vec3 high = 1.0 - 2.0 * (1.0 - under) * (1.0 - over);
  return mix(low, high, step(0.5, pivot));
}
` : ''}
void main() {
  vec4 texel = vec4(1.0);
  float coverage = 1.0;
  if ((v_info & 2048u) != 0u) {
    vec2 near = min(v_edge, v_lengths - v_edge);
    vec2 amount = min(clamp(near + 0.5, 0.0, 1.0), v_lengths);
    coverage = amount.x * amount.y;
  }
  if ((v_info & 512u) == 0u) {
    vec2 point = clamp(v_pixel, v_bounds.xy, v_bounds.zw);
    if ((v_info & 256u) == 0u) point = floor(point) + 0.5;
    texel = fetchTexel(point);
  }
${clip ? `  for (int index = 0; index < 4; index++) {
    coverage *= clamp(dot(u_planes[index], vec3(v_position, 1.0)) * u_scale + 0.5, 0.0, 1.0);
  }` : ''}
  if ((v_info >> 16u) > 0u && texel.a > 0.0) {
    vec4 source = vec4(texel.rgb / texel.a, 1.0);
    texel.rgb = clamp(vec3(dot(v_red, source), dot(v_green, source), dot(v_blue, source)), 0.0, 1.0) * texel.a;
  }
  texel.rgb = min(texel.rgb * v_multiply.rgb + v_offset * texel.a, vec3(texel.a));
  texel *= v_multiply.a * coverage;
${backdrop ? `  vec4 under = texelFetch(u_backdrop, ivec2(gl_FragCoord.xy), 0);
  vec3 below = under.a > 0.0 ? under.rgb / under.a : vec3(0.0);
  vec3 above = texel.a > 0.0 ? texel.rgb / texel.a : vec3(0.0);
  color.rgb = texel.rgb * (1.0 - under.a) + under.rgb * (1.0 - texel.a) + texel.a * under.a * mixColors(below, above);
  color.a = texel.a + under.a * (1.0 - texel.a);` : `  if ((v_info & 1024u) != 0u) texel.a = 0.0;
  color = texel;`}
}`;

export const FRAGMENTS = [fragment({}), fragment({ clip: true }), fragment({ clip: true, backdrop: true })];
