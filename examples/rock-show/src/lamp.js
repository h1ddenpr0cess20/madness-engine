/**
 * Draws Rock in the dark: only the stone, and the light that falls on him and hangs in the haze. The stone and its granite are the engine's
 * (heroes/rock-granite); the drawing is its own, so that a shaft of light can be cut by him: every lamp's cone is walked through along each line
 * of sight, and is dark behind him. The picture has nothing behind it: it is see-through where it is black.
 */
import * as GFX from 'madness-engine/gfx';
import { createGraniteBoulder, createGraniteStone, GRANITE_CHOICES } from 'madness-engine/heroes/rock-granite';
import { axes, projectionOf, viewOf } from './camera.js';
import { LAMPS } from './rig.js';

/** How big he is: his middle to his skin, about. */
export const RADIUS = 0.93;

const SHARED = `#version 300 es
precision highp float;
uniform vec3 lampAt[${LAMPS}], lampDir[${LAMPS}], lampColor[${LAMPS}];
uniform vec3 lampShape[${LAMPS}]; // the cosine of half the spread, how much it shows in the haze, and whether it is broken into rays
uniform int lamps;
uniform vec3 eye, rock, slamColor;
uniform vec2 slam; // how wide the ring of light off a landing is, and how strong
uniform float time, thick, exposure;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float smoke(vec3 p) {
  p += vec3(time * 0.11, -time * 0.05, time * 0.07);
  float a = sin(p.x * 1.7 + sin(p.y * 2.1 + p.z)) * sin(p.y * 1.3 + sin(p.z * 1.9 + 1.0)) * sin(p.z * 1.5 + sin(p.x * 2.3));
  float b = sin(p.x * 4.1 + sin(p.z * 3.7)) * sin(p.y * 4.7 + sin(p.x * 3.1)) * sin(p.z * 4.3 + 2.0);
  return clamp(0.72 + 0.6 * a + 0.3 * b, 0.12, 1.6);
}
/** How bright a lamp's beam is at a place, by how far off its middle that is: even, with a soft edge. */
float beam(float c, float edge) { float r = sqrt(max(0.0, 1.0 - c * c)) / c / (sqrt(1.0 - edge * edge) / edge); return c <= 0.0 ? 0.0 : smoothstep(1.0, 0.45, r) * (0.7 + 0.3 * smoothstep(0.9, 0.0, r)); }
/** Whether he is between a lamp and a place: 0 in his shadow. */
float clear(vec3 lamp, vec3 p) {
  vec3 d = p - lamp; float l = length(d); d /= l; float s = dot(rock - lamp, d);
  if (s < 0.0 || s > l) return 1.0;
  return smoothstep(${(RADIUS * 0.9).toFixed(3)}, ${(RADIUS * 1.03).toFixed(3)}, length(lamp + d * s - rock));
}
/** The light in the haze between the eye and \`far\` along \`d\`. */
vec3 haze(vec3 d, float far) {
  vec3 sum = vec3(0.0); float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < lamps; i++) {
    vec3 co = eye - lampAt[i], a = lampDir[i]; float edge = lampShape[i].x, e2 = edge * edge, dv = dot(d, a), cv = dot(co, a);
    // The lamp itself: a glow where it hangs.
    float s = max(0.0, -dot(co, d)); if (s < far) { float q = length(co + d * s); sum += lampColor[i] * lampShape[i].y * (0.0035 / (q * q + 0.004)); }
    float A = dv * dv - e2, B = 2.0 * (dv * cv - e2 * dot(co, d)), C = cv * cv - e2 * dot(co, co), D = B * B - 4.0 * A * C;
    if (D <= 0.0) continue;
    D = sqrt(D); float t0 = (-B - D) / (2.0 * A), t1 = (-B + D) / (2.0 * A); if (t0 > t1) { float x = t0; t0 = t1; t1 = x; }
    if (A < 0.0) { if (cv + dv * 0.5 * (t0 + t1) < 0.0) continue; } else if (dv > 0.0) { t0 = t1; t1 = 60.0; } else { t1 = t0; t0 = 0.0; }
    // (No further past him than light would be seen to go.)
    float mid = max(0.0, dot(rock - eye, d)); t0 = max(max(t0, 0.0), mid - 9.0); t1 = min(min(t1, far), mid + 9.0);
    if (t1 <= t0) continue;
    float step = (t1 - t0) / 13.0, got = 0.0;
    for (int j = 0; j < 13; j++) {
      vec3 p = eye + d * (t0 + (float(j) + dither) * step), v = p - lampAt[i]; float l = length(v);
      got += beam(dot(v, a) / l, edge) * smoke(p) * clear(lampAt[i], p) * exp(-l * 0.13) / (0.35 + 0.16 * l * l);
    }
    if (lampShape[i].z > 0.0) {
      // Seen from in front, a lamp right behind him comes round his edges in rays.
      vec3 m = normalize(eye + d * mid - lampAt[i]), x = normalize(cross(a, vec3(0.0, 1.0, 0.01))), y = cross(x, a); float r = atan(dot(m, y), dot(m, x));
      float q = 0.5 + 0.5 * sin(r * 9.0 + time * 0.5 + 1.7 * sin(r * 4.0 - time * 0.3)), o = 0.5 + 0.5 * sin(r * 23.0 - time * 0.8 + 2.0 * sin(r * 7.0)); got *= 0.12 + 1.5 * q * q * (0.35 + 0.65 * o);
    }
    sum += lampColor[i] * lampShape[i].y * got * step * thick;
  }
  // The ring of light that runs out from where he came down.
  if (slam.y > 0.003) {
    float t = (rock.y - 0.86 - eye.y) / d.y;
    if (t > 0.0 && t < far) { vec3 p = eye + d * t; float r = length(p.xz - rock.xz), w = 0.035 + 0.05 * slam.x; float q = (r - slam.x) / w; sum += slamColor * slam.y * (exp(-q * q) + 0.35 * smoothstep(slam.x, slam.x * 0.4, slam.x * 2.0 - r) * step(r, slam.x)) * smoothstep(0.0, 0.06, abs(d.y)); }
  }
  return sum;
}
vec4 develop(vec3 c, float solid) { c = pow(1.0 - exp(-c * exposure), vec3(1.0 / 2.2)); return vec4(c, max(solid, max(c.r, max(c.g, c.b)))); }
`;

const AIR = [`#version 300 es
in vec2 corner; out vec2 at; void main() { at = corner; gl_Position = vec4(corner, 0.9999, 1.0); }`, `${SHARED}
uniform vec3 right, up, back; uniform vec4 frame; in vec2 at; out vec4 color;
void main() { color = develop(haze(normalize(right * (at.x - frame.x) * frame.z + up * (at.y - frame.y) * frame.w - back), 80.0), 0.0); }`];

const STONE = [`#version 300 es
in vec3 position, normal; in vec2 uv; in float tone;
uniform mat4 view, projection; uniform mat3 turn; uniform vec3 squash, rock;
out vec3 at, n, body; out vec2 grain; out float shade;
void main() { vec3 p = turn * position; at = p * squash + rock; n = turn * normal / squash; body = p; grain = uv; shade = tone; gl_Position = projection * view * vec4(at, 1.0); }`, `${SHARED}
uniform sampler2D map, bump; uniform vec3 sky, ground, laser, laserToo, axis, axisX, axisY; uniform int gobo; uniform float spin, relief; uniform vec2 rings[3];
in vec3 at, n, body; in vec2 grain; in float shade; out vec4 color;
void main() {
  vec3 toEye = eye - at; float far = length(toEye); vec3 v = toEye / far, flat_ = normalize(n), N = flat_;
  // The grains stand proud.
  vec3 px = dFdx(at), py = dFdy(at), a = cross(py, N), b = cross(N, px); float det = dot(px, a); vec2 gx = dFdx(grain), gy = dFdy(grain);
  float h = texture(bump, grain).r, dx = textureGrad(bump, grain + gx, gx, gy).r - h, dy = textureGrad(bump, grain + gy, gx, gy).r - h;
  vec3 bent = abs(det) * N - relief * sign(det) * (dx * a + dy * b); if (dot(bent, bent) > 0.0) N = normalize(bent);
  vec3 stone = pow(texture(map, grain).rgb, vec3(2.2)) * shade;
  vec3 sum = stone * mix(ground, sky, 0.5 + 0.5 * N.y);
  // Flakes of mica: each its own way up, and bright when that is toward a lamp.
  vec2 cell = grain * 380.0; float fine = 1.0 - smoothstep(0.5, 1.4, max(length(dFdx(cell)), length(dFdy(cell)))); vec2 id = floor(cell);
  float pickOne = hash(id); bool mica = pickOne > 0.9; vec3 way = normalize(vec3(hash(id + 3.1), hash(id + 7.7), hash(id + 13.3)) * 2.0 - 1.0 + N * 1.6); float round_ = smoothstep(0.5, 0.2, length(fract(cell) - 0.5));
  for (int i = 0; i < lamps; i++) {
    vec3 L = lampAt[i] - at; float l = length(L); L /= l; float shape = beam(dot(-L, lampDir[i]), lampShape[i].x); if (shape <= 0.0) continue;
    float under = smoothstep(-0.08, 0.12, dot(flat_, L)), wet = max(dot(N, L), 0.0) * under; vec3 H = normalize(L + v); float nh = max(dot(N, H), 0.0);
    vec3 c = lampColor[i] * shape * 34.0 / (3.0 + l * l);
    float shine = 0.10 * pow(nh, 22.0) + 0.5 * pow(1.0 - max(dot(N, v), 0.0), 4.0) * pow(nh, 5.0) * 0.5;
    sum += c * (stone * wet + shine * under * wet);
    if (mica) sum += c * under * pow(max(dot(way, H), 0.0), 90.0) * 1.6 * fine * round_;
  }
  // Light drawn on him.
  vec3 q = normalize(body); float lit = 0.0, other = 0.0, z = dot(q, axis), polar = acos(clamp(z, -1.0, 1.0)), round2 = atan(dot(q, axisY), dot(q, axisX)) / 6.2831853;
  vec3 paint = stone * 2.4 + 0.12;
  if (gobo == 1) { float turns = polar * 3.1 + round2 * 3.0 - spin * 3.0, w = fwidth(polar) * 3.1 * 0.9 + 0.035, e = abs(fract(turns) - 0.5); lit = smoothstep(w, w * 0.25, abs(e - 0.0)) + 0.16 * smoothstep(0.32, 0.0, e); float hole = smoothstep(0.02, 0.12, polar) * smoothstep(2.0, 1.45, polar); lit *= hole; }
  if (gobo == 2) {
    float rows = 17.0, row = polar / 3.14159 * rows, ri = floor(row), cols = max(1.0, floor(2.0 * rows * sin((ri + 0.5) / rows * 3.14159))), col = (round2 + 0.5 + spin * (mod(ri, 2.0) < 1.0 ? 1.0 : 0.8)) * cols, ci = mod(floor(col), cols);
    vec2 f = abs(vec2(fract(col), fract(row)) - 0.5); float on = step(0.42, hash(vec2(ri, ci))), dot_ = smoothstep(0.30, 0.22, max(f.x, f.y)) * on; if (hash(vec2(ci, ri + 40.0)) > 0.5) lit = dot_; else other = dot_;
  }
  if (gobo == 3) { float turns = dot(body, axis) * 6.5 - spin * 5.0, w = fwidth(turns) * 0.9 + 0.045, e = abs(fract(turns) - 0.5); lit = smoothstep(w, w * 0.25, e) + 0.12 * smoothstep(0.4, 0.0, e); }
  for (int i = 0; i < 3; i++) { float where = rings[i].x * 5.2, w = 0.022 + fwidth(polar); lit += rings[i].y * (smoothstep(w, 0.0, abs(polar - where)) + 0.22 * exp(-max(0.0, where - polar) * 5.0) * step(polar, where)); }
  sum += paint * (laser * lit + laserToo * other);
  color = develop(sum + haze(-v, far), 1.0);
}`];

function program(gl, [vertex, fragment]) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const at = {}, set = (name, how, ...v) => { at[name] ??= gl.getUniformLocation(p, name); if (at[name]) gl[how](at[name], ...v); };
  return { p, set };
}

/** { canvas, stone(name), draw(view, W, H, state) }: `state` is { rig (rig.js), at, pitch, yaw, lean, squash, slam, granite, time, exposure, thick }. */
export function createLamp() {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL 2 is not to be had');
  const air = program(gl, AIR), stone = program(gl, STONE), geometry = createGraniteStone(GFX), count = geometry.attributes.position.count;
  const buffer = (p, name, data, size) => { const at = gl.getAttribLocation(p, name); if (at < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0); };
  const body = gl.createVertexArray(); gl.bindVertexArray(body);
  buffer(stone.p, 'position', geometry.attributes.position.array, 3); buffer(stone.p, 'normal', geometry.attributes.normal.array, 3); buffer(stone.p, 'uv', geometry.attributes.uv.array, 2);
  buffer(stone.p, 'tone', geometry.attributes.color.array.filter((_, i) => i % 3 === 0), 1);
  const sheet = gl.createVertexArray(); gl.bindVertexArray(sheet); buffer(air.p, 'corner', new Float32Array([-1, -1, 3, -1, -1, 3]), 2);
  const fine = gl.getExtension('EXT_texture_filter_anisotropic'), upload = (image) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
  };
  const cut = new Map(); let bump = null;
  /** Has a granite ready. Each takes a moment to paint, the first time. */
  function quarry(name) { if (!cut.has(name)) { const { material } = createGraniteBoulder(GFX, { color: name, detail: 1 }); bump ??= upload(material.bumpMap.image); cut.set(name, upload(material.map.image)); } return cut.get(name); }
  quarry('gray');

  function common(q, W, H, view, s) {
    const { lamps } = s.rig, pad = (list, n) => { const a = new Float32Array(LAMPS * n); list.forEach((v, i) => a.set(v, i * n)); return a; };
    gl.useProgram(q.p); q.set('lamps', 'uniform1i', lamps.length); q.set('lampAt', 'uniform3fv', pad(lamps.map((l) => l.at), 3)); q.set('lampDir', 'uniform3fv', pad(lamps.map((l) => l.dir), 3)); q.set('lampColor', 'uniform3fv', pad(lamps.map((l) => l.color), 3)); q.set('lampShape', 'uniform3fv', pad(lamps.map((l) => [Math.cos(l.spread), l.haze, l.rays]), 3));
    q.set('eye', 'uniform3fv', view.at); q.set('rock', 'uniform3fv', s.at); q.set('time', 'uniform1f', s.time); q.set('thick', 'uniform1f', s.thick ?? 1); q.set('exposure', 'uniform1f', s.exposure ?? 1);
    q.set('slam', 'uniform2f', ...(s.slam ?? [0, 0])); q.set('slamColor', 'uniform3fv', s.rig.gobo.color);
  }
  return {
    canvas, granites: GRANITE_CHOICES, quarry,
    draw(view, W, H, s) {
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const granite = quarry(s.granite ?? 'gray'), [r, u, b] = axes(view), f = (view.k ?? 1) / Math.tan((view.fov * Math.PI) / 360), aspect = W / H, { gobo, wash } = s.rig;
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthFunc(gl.LEQUAL);
      if (!s.gone) {
        common(stone, W, H, view, s);
        const cp = Math.cos(s.pitch), sp = Math.sin(s.pitch), cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), cl = Math.cos(s.lean ?? 0), sl = Math.sin(s.lean ?? 0), of = (x, y, z) => { [y, z] = [y * cp - z * sp, y * sp + z * cp]; [x, y] = [x * cl - y * sl, x * sl + y * cl]; return [x * cy + z * sy, y, z * cy - x * sy]; };
        stone.set('turn', 'uniformMatrix3fv', false, [...of(1, 0, 0), ...of(0, 1, 0), ...of(0, 0, 1)]); stone.set('squash', 'uniform3f', 1 + 0.5 * s.squash, 1 - s.squash, 1 + 0.5 * s.squash);
        stone.set('view', 'uniformMatrix4fv', false, viewOf(view)); stone.set('projection', 'uniformMatrix4fv', false, projectionOf(view, aspect, 0.03, 60));
        stone.set('sky', 'uniform3fv', wash.sky); stone.set('ground', 'uniform3fv', wash.ground); stone.set('relief', 'uniform1f', s.relief ?? 0.022);
        const A = gobo.axis, X = Math.abs(A[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], c = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], n = (v) => { const l = Math.hypot(...v); return v.map((e) => e / l); }, ax = n(c(X, A));
        stone.set('axis', 'uniform3fv', A); stone.set('axisX', 'uniform3fv', ax); stone.set('axisY', 'uniform3fv', c(A, ax)); stone.set('gobo', 'uniform1i', { spiral: 1, dots: 2, contour: 3 }[gobo.kind] ?? 0); stone.set('spin', 'uniform1f', gobo.turn); stone.set('laser', 'uniform3fv', gobo.color); stone.set('laserToo', 'uniform3fv', gobo.second);
        const rings = new Float32Array(6); gobo.rings.forEach((e, i) => { rings[i * 2] = e.age; rings[i * 2 + 1] = e.k; }); stone.set('rings', 'uniform2fv', rings);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, granite); stone.set('map', 'uniform1i', 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bump); stone.set('bump', 'uniform1i', 1); gl.activeTexture(gl.TEXTURE0);
        gl.bindVertexArray(body); gl.drawArrays(gl.TRIANGLES, 0, count);
      }
      common(air, W, H, view, s); air.set('right', 'uniform3fv', r); air.set('up', 'uniform3fv', u); air.set('back', 'uniform3fv', b); air.set('frame', 'uniform4f', view.x ?? 0, view.y ?? 0, aspect / f, 1 / f);
      gl.bindVertexArray(sheet); gl.drawArrays(gl.TRIANGLES, 0, 3);
      return canvas;
    },
  };
}
