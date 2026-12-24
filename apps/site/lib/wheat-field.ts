// Plate 02, the wheatbelt: wind over a photographed wheat field, drawn live.
//
// The plate is one still photograph. For every pixel of the field the shader
// works out where on the ground it is, reads the wind there, and leans the
// wheat by that much. The wind only ever blows one way and never repeats, so
// there is no loop, no seam and nothing plays backwards.

export type FieldTone = "dark" | "light";

type Picture = TexImageSource;

export interface WheatField {
  /** Match the drawing buffer to the canvas's box. Sizes are CSS pixels. */
  resize(width: number, height: number, density: number): void;
  /** Draw the field at a moment, in seconds. */
  draw(seconds: number): void;
  /** Move the breeze that follows the pointer. CSS pixels from the canvas's top left. */
  stir(x: number, y: number): void;
  /** True when a point is on the orange key. */
  onKey(x: number, y: number): boolean;
  /** Press the key: it dips, and one ring of wind runs out through the wheat. */
  press(seconds: number): void;
  dispose(): void;
}

/** The plate, in its own pixels. `top` is the first row the picture file keeps. */
const PLATE = {
  dark: { width: 1536, top: 440, height: 584, horizon: 518 },
  light: { width: 1536, top: 484, height: 540, horizon: 562 },
} as const;

/** Where the key stands: centre, foot below the horizon, and size, in plate pixels. */
const KEY = { x: 1146, foot: 188, width: 262, height: 262 } as const;

const LOOK = {
  dark: {
    ground: [0x12, 0x13, 0x14],
    glow: [0x6c, 0x70, 0x78],
    low: [0x09, 0x0a, 0x0b],
    high: [0xe4, 0xe6, 0xea],
    sheen: 0.62,
    warmth: 0.62,
    ears: [0.13, 0.4],
    shade: 0.2,
  },
  light: {
    ground: [0xf4, 0xf4, 0xf1],
    glow: [0xfb, 0xfb, 0xfa],
    low: [0x2a, 0x2b, 0x2e],
    high: [0xf9, 0xf9, 0xf7],
    sheen: 0.24,
    warmth: 0.26,
    ears: [0.4, 0.98],
    shade: 0.15,
  },
} as const;

const VERTEX = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }
`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D plate, keycap;
uniform vec2 screen;      // drawing buffer, pixels
uniform vec4 placing;     // buffer pixels per plate pixel, horizon in the buffer, plate x at the left edge, horizon in the plate
uniform vec4 file;        // plate width, first row kept, rows kept, rows of field
uniform vec4 key;         // centre x, foot below the horizon, width, height
uniform vec4 drift;       // how far the wind has carried the gusts, wrapped
uniform float sway;       // phase of the ears' own rocking
uniform vec4 stirAt;      // pointer in the plate, and the push it carries
uniform vec2 ring;        // radius and strength of the wind from a pressed key
uniform float pressed;
uniform vec3 ground, glow, low, high;
uniform vec4 finish;      // gust sheen, warmth beside the key, how dark a shaded ear is, how bright a lit one is
uniform float shade;      // how much the key darkens the wheat at its foot

float hash(vec2 p) {
  p = mod(p, 256.0);
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float grey(vec2 at) {
  vec2 uv = vec2(at.x / file.x, (at.y - file.y) / file.z);
  return texture2D(plate, uv).r;
}

// The same, but keeping the awns crisp: Catmull-Rom from five reads.
float crisp(vec2 at) {
  vec2 mid = floor(at - 0.5) + 0.5, f = at - mid;
  vec2 a = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 b = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 c = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 d = f * f * (-0.5 + 0.5 * f);
  vec2 bc = b + c, inner = mid + c / bc, lo = mid - 1.0, hi = mid + 2.0;
  float sum = grey(vec2(inner.x, lo.y)) * bc.x * a.y + grey(vec2(lo.x, inner.y)) * a.x * bc.y
    + grey(inner) * bc.x * bc.y
    + grey(vec2(hi.x, inner.y)) * d.x * bc.y + grey(vec2(inner.x, hi.y)) * bc.x * d.y;
  return sum / (bc.x * a.y + a.x * bc.y + bc.x * bc.y + d.x * bc.y + bc.x * d.y);
}

// Wind at a place on the ground: long gusts, broken up by smaller ones.
float wind(vec2 spot) {
  float broad = noise(vec2(spot.x * 0.42, spot.y * 0.5) - drift.xy);
  float fine = noise(vec2(spot.x * 1.15, spot.y * 1.3) - drift.zw + 71.0);
  return smoothstep(0.22, 0.86, broad * 0.68 + fine * 0.32);
}

void main() {
  vec2 frag = vec2(gl_FragCoord.x, screen.y - gl_FragCoord.y);
  vec2 at = vec2(placing.z + frag.x / placing.x, placing.w + (frag.y - placing.y) / placing.x);
  float below = (at.y - placing.w) / file.w;

  // Sky: the page's own ground, easing into a band of light at the horizon.
  float up = clamp(-below * file.w / 300.0, 0.0, 1.0);
  float band = pow(1.0 - up, 3.4);
  vec3 sky = mix(ground, glow, band);
  float trees = at.y > file.y + 1.0 ? grey(at) / 0.784 : 1.0;
  vec3 colour = sky * mix(1.0, min(trees, 1.04), smoothstep(file.y, file.y + 12.0, at.y));

  float luma = 0.0, ear = 0.0;
  float gust = 0.0;
  if (below > 0.0) {
    float near = below + 0.05;
    vec2 spot = vec2((at.x - file.x * 0.5) / (file.w * near), 1.0 / near);
    gust = wind(spot);

    // Each clump rocks on its own beat, more when the gust is on it.
    float beat = noise(at * vec2(0.0062, 0.0036) + 13.0) * 5.4 + noise(at * vec2(0.021, 0.009)) * 0.7;
    float rock = sin(sway + beat) * (0.25 + gust) + 0.4 * sin(sway * 1.73 + beat * 1.9) * gust;

    vec2 lean = vec2((gust - 0.35) * 30.0 + rock * 4.2, 0.0);

    vec2 fromStir = (at - stirAt.xy) / vec2(210.0, 120.0) / (0.35 + below);
    lean.x += stirAt.z * exp(-dot(fromStir, fromStir)) * 30.0;
    gust += abs(stirAt.w) * exp(-dot(fromStir, fromStir)) * 0.4;

    vec2 keySpot = vec2((key.x - file.x * 0.5) / (file.w * (key.y / file.w + 0.05)), 1.0 / (key.y / file.w + 0.05));
    vec2 away = vec2(spot.x - keySpot.x, (spot.y - keySpot.y) * 1.2);
    float far = length(away);
    float wave = ring.y * exp(-pow((far - ring.x) / 0.55, 2.0));
    lean.x += wave * away.x / max(far, 0.2) * 26.0;
    gust += wave * 0.6;

    float reach = below * (0.55 + 0.45 * below) * 1.35;
    vec2 from = at - lean * reach;
    from.y -= abs(lean.x) * reach * 0.16;
    from.y = max(from.y, placing.w + 1.0);
    luma = crisp(from);
    ear = smoothstep(finish.z, finish.w, luma);

    float sheen = (gust - 0.42) * finish.x;
    luma *= 1.0 + sheen * (0.55 + 0.9 * luma);
    colour = mix(low, high, clamp(luma, 0.0, 1.0));

    // The far edge of the field takes the light of the sky.
    colour = mix(colour, sky * 0.86, 0.5 * exp(-below * 16.0));

    // A little of the key's colour on the ears beside it.
    vec2 beside = (at - vec2(key.x - 10.0, placing.w + key.y - 4.0)) / vec2(key.z * 0.62, 46.0);
    colour *= mix(vec3(1.0), vec3(1.34, 0.72, 0.5), finish.y * exp(-dot(beside, beside)));
    // And its weight: the wheat at its foot is a little darker.
    vec2 under = (at - vec2(key.x + 18.0, placing.w + key.y - 16.0)) / vec2(key.z * 0.58, 26.0);
    colour *= 1.0 - shade * exp(-dot(under, under));
  }

  // The key stands in the field. Ears in front of its foot are the bright ones
  // in the photograph, so its edge is the wheat's own and moves with it.
  float foot = placing.w + key.y;
  vec2 cap = vec2((at.x - key.x) / key.z + 0.5, (at.y - pressed * 5.0 - (foot - key.w)) / key.w);
  if (cap.x > 0.0 && cap.x < 1.0 && cap.y > 0.0 && cap.y < 1.0) {
    vec4 face = texture2D(keycap, cap);
    float hidden = 0.0;
    if (below > 0.0) {
      float tuft = noise(vec2(at.x * 0.045, 3.0)) * 26.0 + noise(vec2(at.x * 0.13, 9.0)) * 12.0;
      float down = clamp((at.y - (foot - 104.0) - tuft) / 82.0, 0.0, 1.0);
      hidden = smoothstep(0.62, 0.86, down * 0.98 + ear * 0.52 * smoothstep(0.0, 0.3, down));
      face.rgb *= 1.0 - 0.5 * down * down;
    }
    colour = mix(colour, face.rgb / max(face.a, 0.004), face.a * (1.0 - hidden));
  }

  // Half a step of noise, so the sky has no bands.
  colour += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(colour, 1.0);
}
`;

const wrap = (value: number) => value - Math.floor(value / 256) * 256;
const unit = (rgb: readonly number[]) => rgb.map((part) => part / 255) as [number, number, number];

export function createWheatField(
  gl: WebGLRenderingContext,
  tone: FieldTone,
  pictures: { readonly plate: Picture; readonly keycap: Picture },
): WheatField | null {
  const program = link(gl);
  if (!program) return null;

  const plate = PLATE[tone];
  const look = LOOK[tone];
  const at = (name: string) => gl.getUniformLocation(program, name);
  const where = {
    screen: at("screen"),
    placing: at("placing"),
    drift: at("drift"),
    sway: at("sway"),
    stirAt: at("stirAt"),
    ring: at("ring"),
    pressed: at("pressed"),
  };

  gl.useProgram(program);
  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const textures = [pictures.plate, pictures.keycap].map((picture, slot) => hang(gl, picture, slot));
  gl.uniform1i(at("plate"), 0);
  gl.uniform1i(at("keycap"), 1);
  const depth = plate.top + plate.height - plate.horizon;
  gl.uniform4f(at("file"), plate.width, plate.top, plate.height, depth);
  gl.uniform4f(at("key"), KEY.x, KEY.foot, KEY.width, KEY.height);
  gl.uniform3f(at("ground"), ...unit(look.ground));
  gl.uniform3f(at("glow"), ...unit(look.glow));
  gl.uniform3f(at("low"), ...unit(look.low));
  gl.uniform3f(at("high"), ...unit(look.high));
  gl.uniform4f(at("finish"), look.sheen, look.warmth, look.ears[0], look.ears[1]);
  gl.uniform1f(at("shade"), look.shade);

  let scale = 1;
  let horizon = 0;
  let left = 0;
  let last = 0;
  let goal = { x: 0, y: 0, push: 0 };
  const breeze = { x: 0, y: 0, push: 0 };
  let pressedAt = -60;

  return {
    resize(width, height, density) {
      gl.canvas.width = Math.max(1, Math.round(width * density));
      gl.canvas.height = Math.max(1, Math.round(height * density));
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
      // The field takes the bottom third of the width, but never less than a
      // phone needs or more than leaves the words their sky.
      const field = Math.min(560, Math.max(286, width * 0.33));
      scale = Math.max(field / (depth - 2), (width * 1.035) / plate.width);
      horizon = height - field;
      const seen = width / scale;
      // On a narrow screen, hold the key right of centre.
      left = Math.min(plate.width - seen - 14, Math.max(14, KEY.x - seen * 0.66));
      gl.uniform2f(where.screen, gl.canvas.width, gl.canvas.height);
      gl.uniform4f(where.placing, scale * density, horizon * density, left, plate.horizon);
    },
    draw(seconds) {
      const step = Math.min(0.1, Math.max(0, seconds - last));
      last = seconds;
      const ease = 1 - Math.exp(-step * 3.2);
      breeze.x += (goal.x - breeze.x) * ease;
      breeze.y += (goal.y - breeze.y) * ease;
      breeze.push += (goal.push - breeze.push) * (1 - Math.exp(-step * 2.4));
      goal.push *= Math.exp(-step * 1.8);

      const t = seconds + 40;
      gl.uniform4f(where.drift, wrap(t * 0.115), wrap(t * -0.018), wrap(t * 0.27), wrap(t * -0.03));
      gl.uniform1f(where.sway, (t * 1.35) % (Math.PI * 200));
      gl.uniform4f(where.stirAt, breeze.x, breeze.y, breeze.push, breeze.push);
      const since = seconds - pressedAt;
      gl.uniform2f(where.ring, since * 1.5, since < 9 ? Math.exp(-since * 0.42) * Math.min(1, since * 3) : 0);
      gl.uniform1f(where.pressed, since < 1.2 ? Math.sin(Math.min(1, since / 0.9) * Math.PI) : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    stir(x, y) {
      const next = { x: left + x / scale, y: plate.horizon + (y - horizon) / scale };
      const moved = next.x - goal.x;
      if (goal.push === 0 && breeze.push < 0.01) Object.assign(breeze, next);
      const push = Math.max(-1, Math.min(1, goal.push * 0.86 + moved * 0.012));
      goal = { ...next, push };
    },
    onKey(x, y) {
      const px = left + x / scale - KEY.x;
      const py = (y - horizon) / scale;
      return Math.abs(px) < KEY.width * 0.45 && py < KEY.foot - 10 && py > KEY.foot - KEY.height;
    },
    press(seconds) {
      pressedAt = seconds;
    },
    dispose() {
      for (const texture of textures) gl.deleteTexture(texture);
      gl.deleteBuffer(corners);
      gl.deleteProgram(program);
    },
  };
}

function hang(gl: WebGLRenderingContext, picture: Picture, slot: number) {
  const texture = gl.createTexture();
  gl.activeTexture(slot === 0 ? gl.TEXTURE0 : gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, slot === 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return texture;
}

function link(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(kind);
    if (!shader || !program) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}
