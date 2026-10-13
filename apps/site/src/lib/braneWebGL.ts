import { BRANE, RIPPLES, TRACE_POINTS, innerFadeWidth, type BraneSide } from './braneScene';
import { braneColors, verticalFade, type MarginFrame, type MarginRenderer, type RendererEvents } from './braneRenderer';

/** Membrane mesh resolution: (s, t) ∈ [-1, 1]², displaced on the GPU. Fine enough for the spike funnels. */
const GRID_S = 160, GRID_T = 48;
const RIBBON_HALF_WIDTH = 3.2;
const ENDPOINT_SIZE = 9;
const WAVES = new Float32Array(RIPPLES.flatMap(w => [w.ky, w.kz, w.omega, w.amplitude]));
const WAVE_PHASES = new Float32Array(RIPPLES.map(w => w.phase));

const MEMBRANE_VERTEX = `
precision highp float;
attribute vec2 aGrid;
uniform vec3 uAnchors[${BRANE.strings}];
uniform vec4 uWaves[3];
uniform vec3 uWavePhase;
uniform float uTime;
uniform vec4 uShape;
uniform vec3 uSpike;
uniform vec4 uCamera;
uniform vec4 uScreen;
uniform float uMirror;
varying vec2 vGrid;
varying vec3 vNormal;
varying vec3 vPosition;
varying float vGlow;

void main() {
  vec2 p = vec2(aGrid.x * uShape.x, aGrid.y * uShape.y);
  float h = uShape.z * aGrid.x * aGrid.x + uShape.w * aGrid.y * aGrid.y;
  vec2 grad = vec2(2.0 * uShape.z * aGrid.x / uShape.x, 2.0 * uShape.w * aGrid.y / uShape.y);
  for (int i = 0; i < 3; i++) {
    vec4 wave = uWaves[i];
    float phase = wave.x * p.x + wave.y * p.y - wave.z * uTime + uWavePhase[i];
    h += wave.w * sin(phase);
    grad += wave.w * cos(phase) * wave.xy;
  }
  float glow = 0.0;
  for (int i = 0; i < ${BRANE.strings}; i++) {
    vec3 anchor = uAnchors[i];
    vec2 d = p - anchor.xy;
    float q = dot(d, d);
    if (q < uSpike.x) {
      float fall = 1.0 - q / uSpike.x;
      float profile = uSpike.z - 0.5 * log(q + uSpike.y);
      h += anchor.z * profile * fall * fall;
      float slope = anchor.z * (-0.5 / (q + uSpike.y) * fall * fall - 2.0 * profile * fall / uSpike.x);
      grad += slope * 2.0 * d;
    }
    glow += exp(-q * 60.0);
  }
  vec3 n = normalize(vec3(1.0, -grad.x, -grad.y));
  vec3 cam = vec3(h * uCamera.x - p.y * uCamera.y, p.x, h * uCamera.y + p.y * uCamera.x);
  float w = uCamera.z - cam.z;
  float sx = uScreen.x + uCamera.w * cam.x / w;
  float sy = uScreen.y - uCamera.w * cam.y / w;
  if (uMirror > 0.5) sx = uScreen.z - sx;
  vec2 ndc = vec2(sx / uScreen.z * 2.0 - 1.0, 1.0 - sy / uScreen.w * 2.0);
  gl_Position = vec4(ndc * w, 0.0, w);
  vGrid = aGrid;
  vNormal = vec3(n.x * uCamera.x - n.z * uCamera.y, n.y, n.x * uCamera.y + n.z * uCamera.x);
  vPosition = cam;
  vGlow = glow;
}`;

const MEMBRANE_FRAGMENT = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
varying vec2 vGrid;
varying vec3 vNormal;
varying vec3 vPosition;
varying float vGlow;
uniform vec3 uBase;
uniform vec3 uBright;
uniform float uStrength;
uniform float uDistance;
uniform vec2 uBacking;
uniform float uMirror;
uniform float uInnerFade;

float gridLine(float coord, float count) {
  float x = coord * count;
  float d = abs(fract(x - 0.5) - 0.5) / max(fwidth(x), 0.0001);
  return 1.0 - min(d, 1.0);
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vec3(0.0, 0.0, uDistance) - vPosition);
  float fresnel = pow(1.0 - abs(dot(n, v)), 2.0);
  vec2 g = vGrid * 0.5 + 0.5;
  float fine = max(gridLine(g.x, 32.0), gridLine(g.y, 12.0));
  float major = max(gridLine(g.x, 8.0), gridLine(g.y, 3.0));
  float lines = max(fine * 0.36, major);
  float glow = clamp(vGlow, 0.0, 1.0);
  // Equipotentials: two faint rings around each endpoint, which acts as a point charge on the brane.
  float rings = gridLine(vGlow, 3.0) * smoothstep(0.05, 0.2, vGlow) * (1.0 - smoothstep(0.55, 0.85, vGlow)) * 0.2;
  float edge = smoothstep(1.0, 0.8, abs(vGrid.x)) * smoothstep(1.0, 0.62, abs(vGrid.y));
  float y = gl_FragCoord.y / uBacking.y;
  float vertical = smoothstep(0.0, 0.1, y) * smoothstep(1.0, 0.9, y);
  float inner = uMirror > 0.5 ? gl_FragCoord.x : uBacking.x - gl_FragCoord.x;
  float near = 0.45 + 0.55 * smoothstep(-0.9, 0.7, vPosition.z);
  vec3 color = uBase * (0.05 + 0.3 * fresnel) + uBright * (lines * (0.12 + 0.4 * fresnel + 0.32 * glow) + rings + glow * 0.05);
  vec3 c = color * edge * vertical * smoothstep(0.0, uInnerFade, inner) * near * uStrength;
  gl_FragColor = vec4(c, max(max(c.r, c.g), c.b));
}`;

const STRING_VERTEX = `
precision highp float;
attribute vec4 aString;
uniform vec2 uSize;
varying float vAcross;
varying float vAlpha;
void main() {
  gl_Position = vec4(aString.x / uSize.x * 2.0 - 1.0, 1.0 - aString.y / uSize.y * 2.0, 0.0, 1.0);
  vAcross = aString.z;
  vAlpha = aString.w;
}`;

const STRING_FRAGMENT = `
precision mediump float;
varying float vAcross;
varying float vAlpha;
uniform vec3 uCore;
uniform vec3 uGlow;
uniform float uStrength;
uniform vec2 uBacking;
void main() {
  float core = exp(-vAcross * vAcross * 10.0);
  float halo = exp(-vAcross * vAcross * 2.4) * 0.22;
  float y = gl_FragCoord.y / uBacking.y;
  float vertical = smoothstep(0.0, 0.08, y) * smoothstep(1.0, 0.92, y);
  vec3 c = (uCore * core + uGlow * halo) * vAlpha * uStrength * vertical;
  gl_FragColor = vec4(c, max(max(c.r, c.g), c.b));
}`;

const POINT_VERTEX = `
precision highp float;
attribute vec4 aPoint;
uniform vec2 uSize;
uniform float uPixelRatio;
varying float vAlpha;
void main() {
  gl_Position = vec4(aPoint.x / uSize.x * 2.0 - 1.0, 1.0 - aPoint.y / uSize.y * 2.0, 0.0, 1.0);
  gl_PointSize = aPoint.z * uPixelRatio;
  vAlpha = aPoint.w;
}`;

const POINT_FRAGMENT = `
precision mediump float;
varying float vAlpha;
uniform vec3 uGlow;
uniform float uStrength;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  vec3 c = (vec3(1.0) * exp(-r2 * 14.0) + uGlow * exp(-r2 * 3.5) * 0.35) * vAlpha * uStrength;
  gl_FragColor = vec4(c, max(max(c.r, c.g), c.b));
}`;

interface Program { program: WebGLProgram; attribute: number; uniforms: Record<string, WebGLUniformLocation | null>; }

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function link(gl: WebGLRenderingContext, vertex: string, fragment: string, attribute: string, uniforms: readonly string[]): Program | null {
  const vs = compile(gl, gl.VERTEX_SHADER, vertex), fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }
  const locations: Record<string, WebGLUniformLocation | null> = {};
  for (const name of uniforms) locations[name] = gl.getUniformLocation(program, name);
  return { program, attribute: gl.getAttribLocation(program, attribute), uniforms: locations };
}

function membraneMesh() {
  const grid = new Float32Array((GRID_S + 1) * (GRID_T + 1) * 2);
  for (let s = 0; s <= GRID_S; s++) for (let t = 0; t <= GRID_T; t++) {
    const at = (s * (GRID_T + 1) + t) * 2;
    grid[at] = -1 + (2 * s) / GRID_S;
    grid[at + 1] = -1 + (2 * t) / GRID_T;
  }
  const indices = new Uint16Array(GRID_S * GRID_T * 6);
  let at = 0;
  for (let s = 0; s < GRID_S; s++) for (let t = 0; t < GRID_T; t++) {
    const a = s * (GRID_T + 1) + t, b = a + GRID_T + 1;
    indices.set([a, b, a + 1, a + 1, b, b + 1], at);
    at += 6;
  }
  return { grid, indices };
}

/** WebGL renderer for one gutter. Returns null when WebGL is missing, would be slow (major performance caveat,
 *  e.g. software rendering on older devices), or lacks shader derivatives; the caller then uses Canvas 2D. */
export function createWebGLRenderer(canvas: HTMLCanvasElement, side: BraneSide, events: RendererEvents): MarginRenderer | null {
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl', {
      alpha: true, premultipliedAlpha: true, antialias: true, depth: false, stencil: false,
      preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: true, powerPreference: 'low-power',
    });
  } catch { /* WebGL may be disabled. */ }
  if (!gl || !gl.getExtension('OES_standard_derivatives')) return null;
  const context = gl;
  const colors = braneColors(side);
  const baseColor = new Float32Array(colors.base), brightColor = new Float32Array(colors.bright);
  const stringCore = new Float32Array(colors.bright.map(value => value * 0.55 + 0.42));
  const mesh = membraneMesh();
  const ribbon = new Float32Array(BRANE.strings * TRACE_POINTS * 2 * 4);
  const points = new Float32Array(BRANE.strings * 4);
  const anchors = new Float32Array(BRANE.strings * 3);
  let membrane: Program | null = null, strings: Program | null = null, endpoints: Program | null = null;
  let gridBuffer: WebGLBuffer | null = null, indexBuffer: WebGLBuffer | null = null;
  let ribbonBuffer: WebGLBuffer | null = null, pointBuffer: WebGLBuffer | null = null;
  let lost = false;

  function init(): boolean {
    context.getExtension('OES_standard_derivatives');
    membrane = link(context, MEMBRANE_VERTEX, MEMBRANE_FRAGMENT, 'aGrid', [
      'uAnchors', 'uWaves', 'uWavePhase', 'uTime', 'uShape', 'uSpike', 'uCamera', 'uScreen', 'uMirror',
      'uBase', 'uBright', 'uStrength', 'uDistance', 'uBacking', 'uInnerFade',
    ]);
    strings = link(context, STRING_VERTEX, STRING_FRAGMENT, 'aString', ['uSize', 'uCore', 'uGlow', 'uStrength', 'uBacking']);
    endpoints = link(context, POINT_VERTEX, POINT_FRAGMENT, 'aPoint', ['uSize', 'uPixelRatio', 'uGlow', 'uStrength']);
    gridBuffer = context.createBuffer();
    indexBuffer = context.createBuffer();
    ribbonBuffer = context.createBuffer();
    pointBuffer = context.createBuffer();
    if (!membrane || !strings || !endpoints || !gridBuffer || !indexBuffer || !ribbonBuffer || !pointBuffer) return false;
    context.bindBuffer(context.ARRAY_BUFFER, gridBuffer);
    context.bufferData(context.ARRAY_BUFFER, mesh.grid, context.STATIC_DRAW);
    context.bindBuffer(context.ELEMENT_ARRAY_BUFFER, indexBuffer);
    context.bufferData(context.ELEMENT_ARRAY_BUFFER, mesh.indices, context.STATIC_DRAW);
    context.bindBuffer(context.ARRAY_BUFFER, ribbonBuffer);
    context.bufferData(context.ARRAY_BUFFER, ribbon.byteLength, context.DYNAMIC_DRAW);
    context.bindBuffer(context.ARRAY_BUFFER, pointBuffer);
    context.bufferData(context.ARRAY_BUFFER, points.byteLength, context.DYNAMIC_DRAW);
    context.disable(context.DEPTH_TEST);
    context.enable(context.BLEND);
    context.blendFunc(context.ONE, context.ONE);
    return true;
  }

  function useAttribute(program: Program, buffer: WebGLBuffer) {
    context.bindBuffer(context.ARRAY_BUFFER, buffer);
    context.enableVertexAttribArray(program.attribute);
    context.vertexAttribPointer(program.attribute, program === membrane ? 2 : 4, context.FLOAT, false, 0, 0);
  }

  const onLost = (event: Event) => { event.preventDefault(); lost = true; events.lost(); };
  const onRestored = () => { lost = !init(); if (!lost) events.restored(); };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  if (!init()) {
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    return null;
  }

  return {
    kind: 'webgl',
    draw(frame: MarginFrame) {
      if (lost || !membrane || !strings || !endpoints || !gridBuffer || !indexBuffer || !ribbonBuffer || !pointBuffer) return;
      const { view } = frame, u = membrane.uniforms;
      const pixelRatio = canvas.width / Math.max(1, view.width);
      context.viewport(0, 0, canvas.width, canvas.height);
      context.clearColor(0, 0, 0, 0);
      context.clear(context.COLOR_BUFFER_BIT);

      frame.anchors.forEach((anchor, i) => { anchors[i * 3] = anchor.y; anchors[i * 3 + 1] = anchor.z; anchors[i * 3 + 2] = anchor.charge; });
      context.useProgram(membrane.program);
      context.uniform3fv(u.uAnchors ?? null, anchors);
      context.uniform4fv(u.uWaves ?? null, WAVES);
      context.uniform3fv(u.uWavePhase ?? null, WAVE_PHASES);
      context.uniform1f(u.uTime ?? null, frame.seconds);
      context.uniform4f(u.uShape ?? null, BRANE.halfHeight, BRANE.halfWidth, BRANE.bowY, BRANE.bowZ);
      context.uniform3f(u.uSpike ?? null, BRANE.spikeRadius ** 2, BRANE.spikeCore ** 2, Math.log(BRANE.spikeRadius));
      context.uniform4f(u.uCamera ?? null, view.cos, view.sin, BRANE.distance, view.focal);
      context.uniform4f(u.uScreen ?? null, view.centerX, view.centerY, view.width, view.height);
      context.uniform1f(u.uMirror ?? null, side === 1 ? 1 : 0);
      context.uniform3fv(u.uBase ?? null, baseColor);
      context.uniform3fv(u.uBright ?? null, brightColor);
      context.uniform1f(u.uStrength ?? null, frame.strength);
      context.uniform1f(u.uDistance ?? null, BRANE.distance);
      context.uniform2f(u.uBacking ?? null, canvas.width, canvas.height);
      context.uniform1f(u.uInnerFade ?? null, innerFadeWidth(view.width) * pixelRatio);
      useAttribute(membrane, gridBuffer);
      context.bindBuffer(context.ELEMENT_ARRAY_BUFFER, indexBuffer);
      context.drawElements(context.TRIANGLES, mesh.indices.length, context.UNSIGNED_SHORT, 0);
      context.disableVertexAttribArray(membrane.attribute);

      // Strings: soft ribbons along each traced half, two vertices per point.
      const ranges: [number, number][] = [];
      let vertex = 0, endpointCount = 0;
      for (const trace of frame.traces) {
        const start = vertex, p = trace.points;
        for (let i = 0; i < trace.count; i++) {
          const prev = Math.max(0, i - 1) * 3, next = Math.min(trace.count - 1, i + 1) * 3;
          const tx = (p[next] ?? 0) - (p[prev] ?? 0), ty = (p[next + 1] ?? 0) - (p[prev + 1] ?? 0);
          const length = Math.hypot(tx, ty) || 1;
          const nx = -ty / length * RIBBON_HALF_WIDTH, ny = tx / length * RIBBON_HALF_WIDTH;
          const x = p[i * 3] ?? 0, y = p[i * 3 + 1] ?? 0, alpha = (p[i * 3 + 2] ?? 0) * trace.intensity;
          const at = vertex * 4;
          ribbon[at] = x + nx; ribbon[at + 1] = y + ny; ribbon[at + 2] = 1; ribbon[at + 3] = alpha;
          ribbon[at + 4] = x - nx; ribbon[at + 5] = y - ny; ribbon[at + 6] = -1; ribbon[at + 7] = alpha;
          vertex += 2;
        }
        if (vertex - start >= 4) ranges.push([start, vertex - start]);
        const x = p[0] ?? 0, y = p[1] ?? 0;
        if (trace.count > 1 && x >= -ENDPOINT_SIZE && x <= view.width + ENDPOINT_SIZE) {
          const at = endpointCount * 4;
          points[at] = x; points[at + 1] = y; points[at + 2] = ENDPOINT_SIZE;
          points[at + 3] = trace.intensity * verticalFade(y, view.height) * (p[2] ?? 0);
          endpointCount++;
        }
      }
      context.useProgram(strings.program);
      context.uniform2f(strings.uniforms.uSize ?? null, view.width, view.height);
      context.uniform3fv(strings.uniforms.uCore ?? null, stringCore);
      context.uniform3fv(strings.uniforms.uGlow ?? null, brightColor);
      context.uniform1f(strings.uniforms.uStrength ?? null, frame.strength);
      context.uniform2f(strings.uniforms.uBacking ?? null, canvas.width, canvas.height);
      context.bindBuffer(context.ARRAY_BUFFER, ribbonBuffer);
      context.bufferSubData(context.ARRAY_BUFFER, 0, ribbon.subarray(0, vertex * 4));
      useAttribute(strings, ribbonBuffer);
      for (const [start, count] of ranges) context.drawArrays(context.TRIANGLE_STRIP, start, count);
      context.disableVertexAttribArray(strings.attribute);

      if (endpointCount) {
        context.useProgram(endpoints.program);
        context.uniform2f(endpoints.uniforms.uSize ?? null, view.width, view.height);
        context.uniform1f(endpoints.uniforms.uPixelRatio ?? null, pixelRatio);
        context.uniform3fv(endpoints.uniforms.uGlow ?? null, brightColor);
        context.uniform1f(endpoints.uniforms.uStrength ?? null, frame.strength);
        context.bindBuffer(context.ARRAY_BUFFER, pointBuffer);
        context.bufferSubData(context.ARRAY_BUFFER, 0, points.subarray(0, endpointCount * 4));
        useAttribute(endpoints, pointBuffer);
        context.drawArrays(context.POINTS, 0, endpointCount);
        context.disableVertexAttribArray(endpoints.attribute);
      }
    },
    destroy() {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      if (!lost) {
        for (const buffer of [gridBuffer, indexBuffer, ribbonBuffer, pointBuffer]) if (buffer) context.deleteBuffer(buffer);
        for (const program of [membrane, strings, endpoints]) if (program) context.deleteProgram(program.program);
      }
      context.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
