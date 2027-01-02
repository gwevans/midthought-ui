import {
  clamp,
  mix,
  smooth,
  type Scene,
  type SceneApi,
  type SceneWord,
} from "@/registry/stream-text/scene/scene";

type Ctx = CanvasRenderingContext2D;
type Point = [x: number, y: number];
type Paint = typeof PAINT.light;
type Capsule = [
  x1: number,
  y1: number,
  r1: number,
  x2: number,
  y2: number,
  r2: number,
];
type Foot = { x: number; y: number; roll: number };
type Dog = {
  hip: Point;
  sho: Point;
  hx: number;
  hy: number;
  feet: Foot[];
  kick: boolean;
  roll: number;
  snow: number;
  arch: number;
  yaw: number;
  tilt: number;
  nod: number;
  ears: number;
  flop: number;
  mouth: number;
  tongue: number;
  blink: number;
  wind: number;
  lick: number;
  tail: number;
  curl: number;
  beat: number;
  wave: number;
};
type Glyph = {
  ch: string;
  w: number;
  x: number;
  t: number;
  sx: number;
  sy: number;
  turn: number;
  T: number;
  up: number;
};
type HeapLetter = { x: number; r: number; turn: number; ch: string; j: number };
type Flake = {
  line: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  t: number;
  a: number;
  land?: boolean;
};
type Drift = {
  line: number;
  x: number;
  h: number;
  side: number;
  hit: boolean;
  hV?: number;
  shiver?: number;
};
type WakePuff = { line: number; x: number; r: number; life: number; t: number };
type LastDot = {
  w: SceneWord;
  g: Glyph;
  x: number;
  y: number;
  t: number;
  from: number;
  held: boolean;
  done: boolean;
};

const TAU = Math.PI * 2,
  S = 0.92;
const LEAD = 91 * S,
  NOSE = 46 * S,
  FALL = 0.34;
const spring = (
  on: object,
  k: string,
  to: number,
  f: number,
  z: number,
  dt: number,
) => {
  const o = on as Record<string, number>;
  const vk = k + "V",
    n = Math.ceil(dt / 0.008),
    h = dt / n,
    w = f * TAU;
  for (let i = 0; i < n; i++) {
    o[vk] = (o[vk] || 0) + (w * w * (to - o[k]) - 2 * z * w * (o[vk] || 0)) * h;
    o[k] += o[vk] * h;
  }
};
const frac = (x: number) => x - Math.floor(x);
const bell = (x: number, m: number, s: number) =>
  Math.exp(-(((x - m) / s) ** 2));

const PAINT = {
  light: {
    ink: "#22262d",
    coat: "#67707d",
    white: "#f4f4f1",
    shade: "#b9bec6",
    red: "#e0452c",
    wood: "#cf9350",
    snow: "#f4f8fc",
    lee: "#d3dfea",
    edge: "#8796a8",
    wake: "#e6eef6",
    flake: "#a9b8c8",
  },
  dark: {
    ink: "#0b0c0e",
    coat: "#7f8a9a",
    white: "#f4f4f1",
    shade: "#a4acb8",
    red: "#f0563c",
    wood: "#d79d5c",
    snow: "#e6eef6",
    lee: "#b4c3d2",
    edge: "#0b0c0e",
    wake: "#4a5665",
    flake: "#dfe7f0",
  },
};

const HEAD_SIDE = [
  "..K....K........",
  ".KGK..KGK.......",
  ".KGGKKGGK.......",
  "KGGGGGGGGK......",
  "GGGGGWKGGGK.....",
  "GGGGWWWWWWGKK...",
  "GGGWWWWWWWWKKK..",
  "GGGWWWWWWWWWK...",
  "GGWWWWWKKKKK....",
  ".KWWWKK.........",
];
const HEAD_BACK_EARS = [
  "................",
  "KK..KK..........",
  "KGKKKGKK........",
  "KGGGGGGGGK......",
  "GGGGGWKGGGK.....",
  "GGGGWWWWWWGKK...",
  "GGGWWWWWWWWKKK..",
  "GGGWWWWWWWWWK...",
  "GGWWWWWKKKKK....",
  ".KWWWKK.........",
];
const HEAD_FRONT = [
  "..K.....K..",
  ".KGK...KGK.",
  ".KGGKKKGGK.",
  "KGGGGGGGGGK",
  "KGWWGGGWWGK",
  "KGGKWGWKGGK",
  "KGGWWWWWGGK",
  ".KGWKKKWGK.",
  "..KWWKWWK..",
  "...KWWWK...",
  "....KKK....",
];
const SLED = [
  "......................KK.",
  ".....................KYYK",
  "KKKKKKKKKKKKKKKKKKKK.KKYK",
  "KYYYYYYYYYYYYYYYYYYK..KYK",
  "KKKYKKKKKYKKKKKYKKKK..KYK",
  "..KYK...KYK...KYK.....KYK",
  "KKKYKKKKKYKKKKKYKKKKKKYYK",
  "KYYYYYYYYYYYYYYYYYYYYYYK.",
  "KKKKKKKKKKKKKKKKKKKKKKK..",
];

function joint(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  l1: number,
  l2: number,
  side: number,
) {
  let dx = bx - ax,
    dy = by - ay,
    d = Math.hypot(dx, dy);
  const most = (l1 + l2) * 0.995;
  if (d > most) {
    bx = ax + (dx * most) / d;
    by = ay + (dy * most) / d;
    dx = bx - ax;
    dy = by - ay;
    d = most;
  }
  const a = Math.atan2(dy, dx),
    k = Math.min(
      1.1,
      Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)),
    );
  return [
    ax + Math.cos(a + side * k) * l1,
    ay + Math.sin(a + side * k) * l1,
    bx,
    by,
  ];
}

const PX = 2,
  Q = PX / S,
  COLS = 72,
  ROWS = 40,
  ORIGIN_X = 32,
  GROUND = 34;
const snap = (v: number) => Math.round(v / Q) * Q;

/** Blocks sit on one grid that is fixed to the text, so they never shimmer. */
function blocks(c: Ctx) {
  const m = c.getTransform(),
    size = Math.max(1, Math.round(PX * m.a)),
    left = Math.round(m.e),
    top = Math.round(m.f);
  return {
    at: (x: number) => Math.round((x * m.a) / size),
    fill(x: number, y: number, w: number, h: number, color: string) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = color;
      c.fillRect(left + x * size, top + y * size, w * size, h * size);
      c.setTransform(m);
    },
    image(sprite: HTMLCanvasElement, x: number, y: number, flip: boolean) {
      c.save();
      c.setTransform(
        flip ? -1 : 1,
        0,
        0,
        1,
        left + (flip ? x + 1 : x) * size,
        top + y * size,
      );
      c.imageSmoothingEnabled = false;
      c.drawImage(
        sprite,
        -ORIGIN_X * size,
        -GROUND * size,
        COLS * size,
        ROWS * size,
      );
      c.restore();
    },
  };
}

function inCapsule([x1, y1, r1, x2, y2, r2]: Capsule, x: number, y: number) {
  const dx = x2 - x1,
    dy = y2 - y1,
    u = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(x - x1 - dx * u, y - y1 - dy * u) <= mix(r1, r2, u);
}

const chain = (...js: [number, number, number][]) =>
  js.slice(1).map((b, i): Capsule => [...js[i], ...b]);

function createDogSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = COLS;
  canvas.height = ROWS;
  const c = canvas.getContext("2d")!;
  const color: string[] = new Array(COLS * ROWS),
    torso = new Uint8Array(COLS * ROWS),
    mask = new Uint8Array(COLS * ROWS);

  function part(
    shape: Capsule[],
    fill: (x: number, y: number) => string,
    kind: "behind" | "torso" | "front",
  ) {
    mask.fill(0);
    for (let y = 1; y < ROWS - 1; y++)
      for (let x = 1; x < COLS - 1; x++) {
        const ux = (x - ORIGIN_X + 0.5) * Q,
          uy = (y - GROUND + 1.5) * Q;
        if (shape.some((s) => inCapsule(s, ux, uy))) mask[y * COLS + x] = 1;
      }
    for (let i = COLS; i < mask.length - COLS; i++) {
      if (mask[i]) {
        color[i] = fill(
          ((i % COLS) - ORIGIN_X + 0.5) * Q,
          (Math.floor(i / COLS) - GROUND + 1.5) * Q,
        );
        if (kind === "torso") torso[i] = 1;
      } else if (
        (mask[i - 1] || mask[i + 1] || mask[i - COLS] || mask[i + COLS]) &&
        !(kind === "front" && torso[i])
      )
        color[i] = "K";
    }
  }

  const cell = (x: number, y: number) =>
    (Math.floor(y / Q) + GROUND - 1) * COLS + Math.floor(x / Q) + ORIGIN_X;

  function strap(a: Point, b: Point) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Q) * 2;
    for (let i = 0; i <= n; i++) {
      const at = cell(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n));
      if (torso[at] && color[at] !== "K") color[at] = "R";
    }
  }

  function stamp(
    rows: string[],
    x: number,
    y: number,
    flip: boolean,
    lean: number,
    blink: boolean,
  ) {
    rows.forEach((row, j) => {
      const shift = Math.round(lean * (rows.length / 2 - j));
      for (let i = 0; i < row.length; i++) {
        let ch = row[flip ? row.length - 1 - i : i];
        if (ch === ".") continue;
        if (blink && ch === "K" && (j === 4 || j === 5) && i > 1)
          if (
            row[i - 1] !== "." &&
            row[i + 1] &&
            row[i + 1] !== "." &&
            row[i + 1] !== "K" &&
            row[i - 1] !== "K"
          )
            ch = "G";
        color[(y + j) * COLS + x + i + shift] = ch;
      }
    });
  }

  function draw(d: Dog, P: Paint, bg: string) {
    color.fill("");
    torso.fill(0);
    const hip: Point = [snap(d.hip[0]), snap(d.hip[1])],
      sho: Point = [snap(d.sho[0]), snap(d.sho[1])],
      head: Point = [snap(d.hx), snap(d.hy)];
    const len = Math.hypot(sho[0] - hip[0], sho[1] - hip[1]),
      ux = (sho[0] - hip[0]) / len,
      uy = (sho[1] - hip[1]) / len;
    const on = (from: Point, u: number, n: number): Point => [
      from[0] + ux * u + uy * n,
      from[1] + uy * u - ux * n,
    ];

    const hind = (f: Foot, near: boolean) => {
      const fx = snap(f.x),
        fy = snap(f.y) - 1.2,
        kx = fx - 3 - Math.sin(f.roll) * 7,
        ky = fy - Math.cos(f.roll) * 8;
      const [mx, my, ax, ay] = joint(hip[0], hip[1] + 1, kx, ky, 10.5, 11, -1);
      const thigh = chain([hip[0], hip[1], 5.6], [mx, my, 3.4]),
        shin = chain(
          [mx, my, 2.9],
          [ax, ay, 2],
          [fx, fy, 1.7],
          [fx + 2.4, fy, 1.5],
        );
      part(
        [...shin, ...thigh],
        (x, y) =>
          !near ? "S" : y < my + 1.5 && inCapsule(thigh[0], x, y) ? "G" : "W",
        near ? "front" : "behind",
      );
    };
    const fore = (f: Foot, near: boolean) => {
      const fx = snap(f.x),
        fy = snap(f.y) - 1.2,
        wx = fx - 0.6 - Math.sin(f.roll) * 4,
        wy = fy - Math.cos(f.roll) * 4;
      const [mx, my, ax, ay] = joint(sho[0], sho[1] + 2, wx, wy, 10.5, 12, 1);
      part(
        chain(
          [sho[0], sho[1] + 2, 4],
          [mx, my, 2.5],
          [ax, ay, 2],
          [fx, fy, 1.7],
          [fx + 2.4, fy, 1.5],
        ),
        (x, y) => (!near ? "S" : y < sho[1] + 3 ? "G" : "W"),
        near ? "front" : "behind",
      );
    };

    hind(d.feet[1], false);
    fore(d.feet[3], false);

    const tail: [number, number, number][] = [],
      wide = [1.9, 2.4, 2.9, 3.1, 2.9, 2.2, 1.4];
    let [tx, ty] = on(hip, -4.5, 3),
      a = d.tail;
    for (let i = 0; i < 7; i++) {
      tail.push([tx, ty, wide[i]]);
      a +=
        d.curl * (0.6 + i * 0.14) + d.wave * Math.sin(d.beat - i * 0.8) * 0.16;
      tx += Math.cos(a) * 3.5;
      ty += Math.sin(a) * 3.5;
    }
    const spine = chain(...tail);
    part(
      spine,
      (x, y) =>
        spine.slice(4).some((s) => inCapsule(s, x, y)) ||
        !spine.some((s) => inCapsule(s, x, y + 2.6))
          ? "W"
          : "G",
      "behind",
    );

    const mid: Point = [(hip[0] + sho[0]) / 2, (hip[1] + sho[1]) / 2 - d.arch];
    const neck: Capsule = [
      ...on(sho, 1.5, 1.5),
      7,
      head[0] - 2.5,
      head[1] + 3,
      5.4,
    ];
    part(
      [
        [...on(hip, 0, 0), 6.3, ...mid, 6.4],
        [...mid, 6.4, ...on(sho, 0, -0.6), 8.2],
        neck,
      ],
      (x, y) => {
        const u = (x - hip[0]) * ux + (y - hip[1]) * uy,
          n = (x - hip[0]) * uy - (y - hip[1]) * ux;
        if (u > len * 0.9) {
          const nx = neck[3] - neck[0],
            ny = neck[4] - neck[1];
          return (x - neck[0]) * ny - (y - neck[1]) * nx < 1 ? "W" : "G";
        }
        return n < -2.4 + smooth(len * 0.5, 0, u) * -6 ? "W" : "G";
      },
      "torso",
    );

    hind(d.feet[0], true);
    fore(d.feet[2], true);

    strap(on(hip, -6, 0.5), on(sho, -3, 1));
    strap(on(sho, -4.5, 10), on(sho, 3.5, -8));
    const nx = neck[3] - neck[0],
      ny = neck[4] - neck[1],
      nl = Math.hypot(nx, ny),
      cx = mix(neck[0], neck[3], 0.5),
      cy = mix(neck[1], neck[4], 0.5);
    strap(
      [cx + (ny / nl) * 9, cy - (nx / nl) * 9],
      [cx - (ny / nl) * 9, cy + (nx / nl) * 9],
    );

    if (d.snow > 0.25)
      for (let x = 1; x < COLS - 1; x++) {
        let y = 2;
        while (y < ROWS && !torso[y * COLS + x]) y++;
        if (y >= ROWS) continue;
        color[y * COLS + x] = color[(y - 1) * COLS + x] = "W";
        if (d.snow > 0.6) {
          color[(y - 2) * COLS + x] = "W";
          color[(y - 3) * COLS + x] ||= "E";
        } else color[(y - 2) * COLS + x] ||= "E";
      }

    const s = Math.sin(d.yaw),
      gx = Math.round(head[0] / Q) + ORIGIN_X,
      gy = Math.round(head[1] / Q) + GROUND;
    if (Math.abs(s) < 0.6)
      stamp(HEAD_FRONT, gx - 5, gy - 7, false, d.tilt * 0.9, d.blink > 0.5);
    else
      stamp(
        d.wind > 0.55 ? HEAD_BACK_EARS : HEAD_SIDE,
        s > 0 ? gx - 4 : gx - 11,
        gy - 6,
        s < 0,
        0,
        d.blink > 0.5,
      );

    const paint: Record<string, string> = {
      K: P.ink,
      G: P.coat,
      W: P.white,
      S: P.shade,
      R: P.red,
      E: P.edge,
    };
    c.clearRect(0, 0, COLS, ROWS);
    for (let y = 1; y < ROWS - 1; y++)
      for (let x = 1; x < COLS - 1; x++) {
        const i = y * COLS + x;
        const near =
          color[i - 1] || color[i + 1] || color[i - COLS] || color[i + COLS];
        if (!color[i] && !near) continue;
        c.fillStyle = color[i] ? paint[color[i]] : bg;
        c.fillRect(x, y, 1, 1);
      }
  }
  return { canvas, draw };
}

export const sledDogScene: Scene = (api) => {
  const rand = api.rand,
    landed = new Set<SceneWord>(),
    drop = new Map<SceneWord, Glyph[]>(),
    flakes: Flake[] = [],
    drifts: Drift[] = [],
    exits: number[] = [],
    wake: WakePuff[] = [];
  const pen = document.createElement("canvas").getContext("2d")!;
  const heap: HeapLetter[] = [];
  const stock = "aseonugceamk";
  [
    [4, 13.5, 23.5, 33],
    [9, 18.5, 28],
    [14, 23.5],
  ].forEach((row, r) =>
    row.forEach((x) =>
      heap.push({
        x: x + (rand() - 0.5) * 1.6,
        r,
        turn: (rand() - 0.5) * 1.7,
        ch: stock[heap.length],
        j: rand(),
      }),
    ),
  );

  let mode = "enter",
    since = 0,
    k = 0,
    X = 0,
    v = 0,
    acc = 0,
    xd = 0,
    vd = 0,
    wi = 0,
    ci = 0,
    width = 0,
    placed = false;
  let phase = 0,
    still = 0,
    nextBump = 60,
    shakeT = -1,
    look = 0,
    dot: LastDot | null = null,
    hop = 0,
    hopV = 0,
    face = 1,
    kicked = 0,
    piled = -1,
    sniff = 0,
    blinkAt = 2,
    tailAt = 0,
    tailLine = 0,
    spray = 0;
  const m: Record<string, number> = {
    gap: 0,
    sit: 0,
    gallop: 0,
    sledY: 0,
    sledA: 0,
    heap: 0,
    lean: 0,
    yaw: 1.2,
    tilt: 0,
    nod: 0,
    ears: 0,
    flop: 0,
    tail: -2,
    curl: 0.4,
    snow: 1,
    mouth: 0,
    tongue: 0,
    turn: 1,
    low: 0,
    hx: 10,
    hy: -15,
    move: 1,
  };

  const PL = () => Math.max(-28, api.bounds.left + 2);
  const base = (i: number) =>
    api.lines[i]?.base ??
    (api.lines.length
      ? api.lines.at(-1)!.base + 32 * (i - api.lines.length + 1)
      : 21.6);
  const glyphs = (w: SceneWord) => {
    const known = drop.get(w);
    if (known) return known;
    pen.font = w.font;
    const chars = [...w.text];
    let s = "";
    const g = chars.map((ch): Glyph => {
      s += ch;
      const cw = pen.measureText(ch).width;
      const x = pen.measureText(s).width - cw;
      return { ch, w: cw, x, t: -1, sx: 0, sy: 0, turn: 0, T: 0, up: 0 };
    });
    drop.set(w, g);
    return g;
  };
  const go = (to: string) => {
    mode = to;
    since = 0;
  };
  const toss = (
    line: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
    r: number,
  ) => flakes.push({ line, x, y, vx, vy, r, t: 0, a: rand() * 6 });
  const burst = (line: number, x: number, dir: number) => {
    for (let i = 0; i < 5; i++)
      toss(
        line,
        x + dir * (6 + i * 4),
        -10 - rand() * 24,
        dir * (30 + rand() * 110),
        -60 - rand() * 90,
        1.6 + rand() * 2.2,
      );
  };

  function exitOf(i: number) {
    const l = api.lines[i];
    if (!l?.full || !api.lines[i + 1]) return null;
    if (exits[i] == null) {
      const nose = i === k ? xd + NOSE : 0;
      exits[i] = Math.max(
        Math.min(api.bounds.width + 30, api.bounds.right - 4),
        nose + 34,
      );
    }
    return exits[i];
  }

  function drive(dt: number, want: number, grip = 4200) {
    const was = v;
    v += clamp(want - v, -6500 * dt, grip * dt);
    acc = mix(acc, (v - was) / Math.max(dt, 0.001), 1 - Math.exp(-dt * 14));
    X += v * dt;
  }

  function toGoal(dt: number, goal: number) {
    const D = goal - X;
    if (D < 0.6 && v < 90) {
      drive(dt, 0);
      v = 0;
      return true;
    }
    const rush =
      260 * smooth(0.16, 0.34, api.t - (api.words.at(-1)?.born ?? 0));
    drive(
      dt,
      Math.max(
        40,
        Math.min(1600, D * 4.8 + rush, Math.sqrt(2 * 2600 * Math.max(0, D))),
      ),
    );
    return false;
  }

  function work(dt: number) {
    const { words, lines } = api;
    const last = words.at(-1);
    let D = -1;
    for (let i = k; i < lines.length; i++) exitOf(i);
    if (exits[k] != null && piled < k) {
      piled = k;
      drifts.push(
        { line: k, x: exits[k], h: 0, side: 1, hit: false },
        { line: k + 1, x: PL(), h: 0, side: -1, hit: false },
      );
    }
    if (last) {
      const end = last.x + last.w + 5;
      D = last.line <= k ? end - X : exits[k] - X + end - PL();
      for (let i = k + 1; i < last.line; i++) D += exits[i] - PL();
    }
    const idle = toGoal(dt, X + Math.max(0, D));
    if (exits[k] != null && X > exits[k]) {
      X += PL() - exits[k];
      k++;
    }
    while (wi < words.length) {
      const w = words[wi],
        gs = glyphs(w),
        g = gs[ci];
      if (w.line > k || (w.line === k && X < w.x + g.x + g.w * 0.5)) break;
      if (
        api.ended &&
        wi === words.length - 1 &&
        ci === gs.length - 1 &&
        g.ch === "." &&
        gs.length > 1
      ) {
        go("dot");
        dot = { w, g, x: 0, y: 0, t: -1, from: 0, held: false, done: false };
        break;
      }
      release(w, g);
      if (++ci === gs.length) {
        ci = 0;
        wi++;
      }
    }
    still = idle && wi === words.length ? still + dt : 0;
    if (api.ended && wi >= words.length) go("leave");
  }

  function release(w: SceneWord, g: Glyph) {
    const over = w.line === k ? clamp(X - (w.x + g.x + g.w / 2), 0, 30) : 0;
    g.t = v > 60 ? Math.min(0.03, over / v) : 0;
    g.sx =
      2 + rand() * 4 + (w.line === k ? X - over : X) - (w.x + g.x + g.w / 2);
    g.sy = 13 + rand() * 7;
    g.turn = (rand() < 0.5 ? -1 : 1) * (1.1 + rand() * 1.9);
    g.T = FALL * (0.92 + rand() * 0.2);
    g.up = 3 + rand() * 4;
    m.heapV = (m.heapV || 0) - 9;
  }

  function ending(dt: number, dot: LastDot) {
    const { w, g } = dot,
      home = w.x + g.x + g.w / 2;
    if (dot.t < 0) {
      toGoal(dt, home + 35);
      if (X >= home + 20) {
        dot.t = 0;
        dot.from = X;
        dot.y = -13;
      }
    } else {
      dot.t += dt;
      toGoal(dt, home + 35);
      if (!dot.held) {
        const t = dot.t;
        dot.x = mix(dot.from, home + 18, 1 - (1 - clamp(t / 0.55)) ** 2);
        dot.y =
          t < 0.16
            ? -13 * (1 - (t / 0.16) ** 2)
            : t < 0.34
              ? -6 * (1 - ((t - 0.25) / 0.09) ** 2)
              : t < 0.46
                ? -2 * (1 - ((t - 0.4) / 0.06) ** 2)
                : 0;
      }
    }
    const reach = 42;
    if (mode === "dot") {
      xd = X + LEAD + m.gap * S;
      vd = v;
      if (dot.t > 0.12) look = -1.35;
      if (dot.t > 0.3) {
        go("back");
        m.turnV = 0;
      }
    } else if (mode === "back") {
      face = -1;
      const goal = dot.x + 4 + reach,
        D = xd - goal;
      sniff = D < 60 ? 1 : 0;
      const want = -Math.min(560, Math.max(D * 11, 40));
      vd += clamp(want - vd, -6000 * dt, 6000 * dt);
      xd += vd * dt;
      if (xd <= goal + 0.6) {
        xd = goal;
        go("push");
      }
    } else if (mode === "push") {
      dot.held = true;
      const D = xd - (home + 4 + reach);
      vd = -Math.min(170, Math.max(D * 13, 34));
      xd += vd * dt;
      dot.x = Math.max(home, xd - 4 - reach);
      dot.y = 0;
      if (dot.x <= home + 0.2) {
        dot.done = true;
        g.t = 9;
        wi = api.words.length;
        vd = 0;
        go("proud");
      }
    } else if (mode === "proud") {
      sniff = 0;
      vd = since < 0.14 ? 60 : 0;
      xd += vd * dt;
      look = 0.12;
      if (since > 0.12 && !hopV && hop === 0) hopV = -120;
      if (since > 0.42) go("leave");
    }
  }

  function leave(dt: number) {
    face = 1;
    look = 0;
    const was = v,
      lead = LEAD + 3;
    vd += clamp(1700 - vd, 0, 4400 * dt);
    xd += vd * dt;
    if (xd - X > lead) {
      if (v < vd * 0.5) {
        m.sledAV = (m.sledAV || 0) - 3;
        m.sledYV = (m.sledYV || 0) - 60;
      }
      X = xd - lead;
      v = vd;
    }
    acc = mix(acc, (v - was) / Math.max(dt, 0.001), 0.2);
  }

  function relayout() {
    exits.length = 0;
    drifts.length = 0;
    wake.length = 0;
    piled = -1;
    const w = api.words[Math.min(wi, api.words.length - 1)];
    if (!w) return;
    k = w.line;
    const g = glyphs(w);
    X = wi < api.words.length ? w.x + g[ci].x : w.x + w.w + 5;
    xd = X + LEAD;
  }

  function pose(dt: number): Dog {
    const speed = Math.abs(vd),
      t = api.t;
    spring(m, "gallop", smooth(230, 520, speed), 3.4, 1, dt);
    const g = clamp(m.gallop),
      stride =
        (mix(54, 112, smooth(150, 480, speed)) +
          88 * smooth(480, 1050, speed)) *
        S;
    phase = phase + (speed * dt) / stride;
    spring(m, "move", smooth(8, 110, speed), 6, 1, dt);
    const move = clamp(m.move),
      step = Math.floor(phase * 8) / 8,
      ph = frac(step),
      cyc = (o: number) => Math.cos(TAU * (ph - o));
    const sitting = mode === "work" && still > 0.12;
    if (!sitting && m.sit > 0.6 && hop === 0 && hopV === 0) {
      hopV = -165;
      m.sitV = -9;
    }
    spring(
      m,
      "sit",
      sitting ? 1 : 0,
      sitting ? 3.6 : 5,
      sitting ? 0.62 : 0.8,
      dt,
    );
    if (hopV || hop) {
      hop += hopV * dt;
      hopV += 1150 * dt;
      if (hop >= 0) {
        hop = 0;
        hopV = 0;
      }
    }
    spring(m, "low", sniff, 5, 0.85, dt);
    spring(m, "turn", face, 6.5, 0.9, dt);

    let sh = 0;
    if (shakeT >= 0) {
      shakeT += dt;
      sh = smooth(0, 0.07, shakeT) * (1 - smooth(0.3, 0.5, shakeT));
      if (shakeT > 0.55) {
        shakeT = -1;
        sh = 0;
      }
    }
    const wob = (lag: number) => Math.sin(TAU * 8.5 * (shakeT - lag));
    const sit = m.sit,
      low = m.low,
      breathe = Math.sin(t * TAU * 3.1);
    const d = {
      roll: sh * wob(0.05),
      snow: m.snow,
      arch: 0.5 + g * move * 3 * cyc(0.95) + sh * 1,
    } as Dog;
    const gy = move * g,
      trot = move * (1 - g);
    const hipY =
      mix(-25.5, -22.5, gy + trot * 0.35) -
      gy * 3.6 * cyc(0.68) -
      trot * 0.9 * Math.cos(2 * TAU * (ph - 0.25)) -
      gy * 1.2 * Math.cos(2 * TAU * (ph - 0.42));
    const shoY =
      mix(-25, -23.5, gy) -
      gy * 3.4 * cyc(0.2) -
      trot * 0.9 * Math.cos(2 * TAU * (ph - 0.25)) -
      gy * 1.2 * Math.cos(2 * TAU * (ph - 0.42));
    const half = 13 + gy * 2 * cyc(0.45);
    d.hip = [
      mix(-half, -8.5, sit),
      mix(hipY, -8.5, sit) + sh * Math.abs(wob(0.1)) * 0.8,
    ];
    d.sho = [
      mix(half, 5.5, sit),
      mix(shoY, -23.5, sit) + low * 5 + sh * Math.abs(wob(0.03)) * 0.8,
    ];
    const hx = mix(mix(10, 14.5, gy), 5, sit) + low * 3,
      hy =
        mix(mix(-18, -10, gy), -18, sit) +
        low * 24 -
        gy * 1.3 * cyc(0.35) +
        (sitting ? breathe * 0.35 : 0);
    spring(m, "hx", hx, 7, 0.8, dt);
    spring(m, "hy", hy, 7, 0.7, dt);
    d.hx = d.sho[0] + m.hx;
    d.hy = mix(-20.5, d.sho[1], 0.7) + m.hy;

    const offs = [
      [0, 0],
      [0.5, 0.13],
      [0.5, 0.5],
      [0, -0.36],
    ];
    const stand = [
        [-14.5, 0],
        [-10.5, 0],
        [11, 0],
        [13.6, 0],
      ],
      seat = [
        [-0.5, 0],
        [2, 0],
        [9.5, 0],
        [11.8, 0],
      ];
    const L = stride / S;
    d.feet = offs.map(([a, b], i) => {
      const hind = i < 2,
        p = frac(step + mix(a, b, g)),
        duty = Math.min(0.54, (hind ? 31 : 29) / L),
        jx = hind ? d.hip[0] : d.sho[0],
        bias = hind ? 1.5 : 1,
        front = (duty * L) / 2 + bias,
        back = front - duty * L;
      let x,
        y = 0,
        roll;
      if (p < duty) {
        x = front - p * L;
        roll = mix(-0.15, 0.55, smooth(0.45, 1, p / duty));
      } else {
        const s = (p - duty) / (1 - duty),
          e = s * s * (3 - 2 * s);
        x =
          mix(back, front, e) -
          gy * 5.5 * Math.sin(TAU * s) * (s < 0.5 ? 0.8 : 1);
        y = -mix(5, 8.5, g) * Math.sin(Math.PI * s) ** 0.85;
        roll = mix(1.15, -0.25, smooth(0.25, 0.95, s)) * (hind ? 1 : 1.15);
      }
      const f = {
        x: mix(stand[i][0], jx + x, move),
        y: y * move,
        roll: roll * move,
      };
      f.x = mix(f.x, seat[i][0], clamp(sit));
      f.y *= 1 - clamp(sit);
      f.roll = mix(f.roll, hind ? 1.05 : 0, clamp(sit));
      if (hop < 0) {
        f.y += -hop * 0.35 * (hind ? -0.2 : -0.5);
        f.roll += -hop * 0.04;
      }
      if (
        g > 0.6 &&
        move > 0.9 &&
        i === 0 &&
        p > duty &&
        kicked !== Math.floor(phase)
      ) {
        kicked = Math.floor(phase);
        d.kick = true;
      }
      return f;
    });

    let yaw = 1.18,
      tilt = gy * 0.1 + gy * 0.07 * cyc(0.3),
      nod = 0,
      blink = 0,
      ears = 0.12 + gy * 0.75,
      mouth = 0.12 + gy * 0.6,
      tongue = gy;
    if (sitting || sit > 0.3) {
      mouth = 0.55 + 0.25 * breathe;
      tongue = 0.85;
      ears = 0;
      const s = still % 2.6;
      if (s > 0.17 && s < 0.37) {
        yaw = -1.25;
        mouth = 0.05;
        tongue = 0;
      } else if (s >= 0.37 && s < 2.2) {
        yaw = 0.1;
        tilt = s > 1.4 ? -0.34 : 0.38;
        if (s < 0.9) blinkAt = Math.max(blinkAt, t + 0.1);
        mouth = 0.35 + 0.15 * breathe;
        nod = -0.3;
      } else yaw = 1.0;
    }
    if (look) {
      yaw = look;
      ears = 0;
    }
    if (mode === "proud") {
      tilt = 0.2;
      mouth = 0.6;
      tongue = 0.9;
    }
    if (low > 0.3) {
      yaw = 1.25;
      tilt = 0.3;
      ears = 0.35;
    }
    if (sh) {
      yaw = 0.35 + 0.75 * wob(0) * sh;
      tilt = 0.42 * wob(0.02) * sh;
      blink = 1;
      ears = 0.1;
    }
    spring(m, "yaw", yaw, sh ? 14 : 5.5, sh ? 0.9 : 0.82, dt);
    spring(m, "tilt", tilt, sh ? 14 : 4.6, sh ? 0.8 : 0.6, dt);
    spring(m, "nod", nod, 5, 0.8, dt);
    spring(m, "ears", ears, 6, 0.45, dt);
    spring(m, "mouth", mouth, 8, 0.9, dt);
    spring(m, "tongue", tongue, 7, 0.9, dt);
    spring(
      m,
      "flop",
      sh ? -0.9 * wob(0.03) * sh : gy * 0.22 * cyc(0.5),
      9,
      0.4,
      dt,
    );
    if (t > blinkAt) {
      blinkAt = t + 1.3 + rand() * 1.5;
      m.wink = 0.13;
    }
    if (m.wink > 0) {
      m.wink -= dt;
      blink = 1;
    }
    const happy = sitting || mode === "proud" || mode === "dot";
    spring(m, "tail", mix(mix(-2.05, -2.75, gy), -2.5, sit), 3.4, 0.5, dt);
    spring(m, "curl", mix(mix(0.5, 0.16, gy), 0.42, sit), 3.4, 0.55, dt);
    Object.assign(d, {
      yaw: m.yaw,
      tilt: m.tilt,
      nod: m.nod,
      ears: m.ears,
      flop: m.flop,
      mouth: clamp(m.mouth, 0, 1.1),
      tongue: m.tongue,
      blink,
      wind: gy,
      lick: 0.25 * Math.sin(phase * TAU - 1) * gy,
      tail: m.tail + sh * 0.5 * wob(0.14),
      curl: m.curl,
      beat: happy ? t * TAU * 4.2 : phase * TAU,
      wave: happy ? 1.9 : 0.5 + gy * 0.9,
    });

    spring(m, "gap", clamp(acc * 0.0045, -13, 5), 3.6, 0.5, dt);
    if (v > 80) {
      nextBump -= v * dt;
      if (nextBump < 0) {
        nextBump = 60 + rand() * 120;
        const p = Math.min(1, v / 700);
        m.sledYV = (m.sledYV || 0) - 75 * p - 20;
        m.sledAV = (m.sledAV || 0) + (rand() - 0.62) * 3.4 * p;
        m.heapV = (m.heapV || 0) - 60 * p;
      }
    }
    spring(m, "sledY", 0, 5.5, 0.35, dt);
    if (m.sledY > 0) {
      m.sledY = 0;
      m.sledYV *= -0.3;
    }
    spring(m, "sledA", -clamp(acc * 0.00003, -0.1, 0.1), 4, 0.35, dt);
    spring(m, "heap", 0, 5, 0.3, dt);
    if (m.heap > 0.6) {
      m.heap = 0.6;
      m.heapV *= -0.4;
    }
    spring(m, "lean", clamp(acc * 0.0011, -4, 4), 3, 0.35, dt);
    return d;
  }

  function left() {
    if (!api.ended) return 99;
    let n = 0;
    for (let i = wi; i < api.words.length; i++)
      n += glyphs(api.words[i]).length;
    return Math.max(0, n - ci - (dot && dot.t >= 0 ? 1 : 0));
  }

  function drawSled(
    c: Ctx,
    P: Paint,
    x: number,
    y: number,
    th: SceneApi["theme"],
  ) {
    c.save();
    const grid = blocks(c),
      gx = grid.at(x - 3),
      gy = grid.at(y + m.sledY * 0.5 + 2) - SLED.length;
    c.translate(x, y + m.sledY * 0.5);
    c.scale(S, S);
    const n = left();
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    c.font = heapFont;
    const show = heap.slice(0, Math.min(n, heap.length));
    const place = (h: HeapLetter, f: (ch: string) => void) => {
      c.save();
      c.translate(
        h.x - m.lean * (0.4 + h.r * 0.55),
        -20.6 - h.r * 9 + m.heap * (0.25 + h.r * 0.3) * 0.5,
      );
      c.rotate(h.turn + m.lean * 0.03 * h.r + m.heap * 0.02 * (h.j - 0.5));
      f(h.ch);
      c.restore();
    };
    c.strokeStyle = th.bg;
    c.lineWidth = 2.6;
    c.fillStyle = th.fg;
    for (const h of show)
      place(h, (ch: string) => {
        c.strokeText(ch, 0, 4.3);
        c.fillText(ch, 0, 4.3);
      });
    c.restore();
    SLED.forEach((row, j) => {
      for (let i = 0; i < row.length; i++)
        if (row[i] !== ".")
          grid.fill(gx + i, gy + j, 1, 1, row[i] === "K" ? P.ink : P.wood);
    });
  }
  let heapFont = "16px system-ui";
  const sprite = createDogSprite();
  let drawnPace = -1,
    drawnAt = -1;

  function plow(dt: number) {
    const at = X - 2 * S,
      push = smooth(110, 620, v);
    if (k !== tailLine || at < tailAt || at - tailAt > 90) {
      tailLine = k;
      tailAt = at;
    }
    while (at - tailAt > 6) {
      tailAt += 6;
      if (push < 0.04 || tailAt < PL() + 4 || tailAt > api.bounds.right)
        continue;
      const age = (at - tailAt) / Math.max(v, 1),
        swell = 0.82 + 0.3 * Math.sin(tailAt / 6.5) * Math.sin(tailAt / 17 + k);
      wake.push({
        line: k,
        x: tailAt,
        r: (2.6 + 8.4 * push) * swell,
        life: clamp(210 / v, 0.2, 0.55),
        t: age,
      });
      spray -= 6;
      if (spray < 0) {
        spray = 20 + rand() * 26;
        toss(
          k,
          tailAt - 6,
          -5 - 9 * push,
          v * (0.12 + rand() * 0.22),
          -(50 + rand() * 90) * (0.4 + push),
          0.9 + rand() * 1.3,
        );
      }
    }
    for (let i = wake.length - 1; i >= 0; i--) {
      const w = wake[i];
      w.t += dt;
      if (w.t > w.life) wake.splice(i, 1);
    }
  }

  function drawWake(c: Ctx, P: Paint) {
    const grid = blocks(c);
    for (const line of new Set(wake.map((w) => w.line))) {
      const y = base(line) + 1.5,
        runs: Point[][] = [[]];
      for (const w of wake) {
        if (w.line !== line) continue;
        const p = w.t / w.life,
          run = runs.at(-1)!,
          high = w.r * 1.75 * smooth(-0.12, 0.22, p) * (1 - p) ** 1.15;
        if (p > 0.3 && high < 1.6) continue;
        if (run.length && w.x - run.at(-1)![0] > 20) runs.push([]);
        runs.at(-1)!.push([w.x, y - high]);
      }
      c.save();
      c.beginPath();
      c.rect(api.bounds.left, y - 40, api.bounds.right - api.bounds.left, 40);
      c.clip();
      const floor = grid.at(y);
      for (const run of runs)
        for (let i = 1, x = grid.at(run[0]?.[0] ?? 0); i < run.length; i++)
          for (; x <= grid.at(run[i][0]); x++) {
            const [ax, ay] = run[i - 1],
              [bx, by] = run[i];
            const high =
              floor -
              grid.at(mix(ay, by, clamp((x * PX - ax) / (bx - ax || 1))));
            if (high < 1) continue;
            grid.fill(x, floor - high, 1, 1, P.edge);
            grid.fill(x, floor - high + 1, 1, high - 1, P.wake);
          }
      c.restore();
    }
  }

  function duck(x: number, i: number) {
    let y = 0;
    if (exits[i] != null) {
      const d = exits[i] - x;
      y += -9 * bell(d, 46, 24) + 13 * smooth(16, -12, d);
    }
    if (i > 0 || api.t < 1) {
      const d = x - PL();
      y += -9 * bell(d, 46, 24) + 13 * smooth(16, -12, d);
    }
    return y;
  }

  function drawTeam(
    c: Ctx,
    P: Paint,
    d: Dog,
    i: number,
    shift: number,
    lo: number,
    hi: number,
  ) {
    const y = base(i),
      sx = X + shift,
      dx = xd + shift,
      th = api.theme;
    if (sx > hi || dx + 60 < lo) return;
    c.save();
    c.beginPath();
    c.rect(lo, y - 120, hi - lo, 122.5);
    c.clip();
    const sy = y + duck(sx + 20, i) * 0.6,
      dy = y + duck(dx, i) + hop;
    drawSled(c, P, sx, sy, th);
    const fx = m.turn < 0 ? -1 : 1,
      rx = d.hip[0] - 5.5,
      ry = d.hip[1] - 1.5;
    const ax = sx + 44,
      ay = sy - 7 + m.sledY * 0.5,
      bx = dx + rx * S * fx,
      by = dy + ry * S;
    const slack = Math.max(
        0,
        (mode === "push" || mode === "proud" || mode === "back" ? 40 : 27) * S -
          Math.hypot(bx - ax, by - ay),
      ),
      sag = Math.min(y - 1 - (ay + by) / 2, slack * 1.3 + 0.5);
    const grid = blocks(c),
      turnX = (ax + bx) / 2,
      turnY = (ay + by) / 2 + sag * 1.6;
    let was = "";
    for (let i = 0; i <= 40; i++) {
      const u = i / 40,
        gx = grid.at(mix(mix(ax, turnX, u), mix(turnX, bx, u), u)),
        gy = grid.at(mix(mix(ay, turnY, u), mix(turnY, by, u), u));
      if (was !== (was = `${gx} ${gy}`)) grid.fill(gx, gy, 1, 1, P.red);
    }
    const pace = Math.floor(phase * 8);
    if (pace !== drawnPace || api.t - drawnAt > 1 / 14) {
      drawnPace = pace;
      drawnAt = api.t;
      sprite.draw(d, P, th.bg);
    }
    grid.image(sprite.canvas, grid.at(dx), grid.at(dy + 2), fx < 0);
    c.restore();
  }

  function drawDrift(c: Ctx, P: Paint, f: Drift) {
    const grid = blocks(c),
      gx = grid.at(f.x + (f.shiver || 0)),
      floor = grid.at(base(f.line) + 2),
      h = Math.max(0.01, f.h);
    const inside = (x: number, y: number) =>
      y < 0 &&
      [
        [-11, -3, 9.5],
        [1, -9, 10.5],
        [12, -4, 9],
      ].some(([cx, cy, r]) => Math.hypot(x - cx, y / h - cy) < r);
    for (let y = -22; y < 0; y++)
      for (let x = -23; x <= 23; x++) {
        const px = x + 0.5,
          py = y + 0.5;
        const fill = inside(px, py);
        if (
          !fill &&
          !inside(px - 1, py) &&
          !inside(px + 1, py) &&
          !(y < -1 && inside(px, py + 1))
        )
          continue;
        grid.fill(
          gx + (f.side < 0 ? -x - 1 : x),
          floor + y,
          1,
          1,
          !fill ? P.edge : inside(px + 4, py - 2) ? P.snow : P.lee,
        );
      }
  }

  return {
    frame(dt) {
      const { front: c, words, bounds, theme } = api,
        P = PAINT[theme.dark ? "dark" : "light"];
      since += dt;
      if (!placed) {
        placed = true;
        X = PL() - 135;
        xd = X + LEAD;
        width = bounds.width;
        drifts.push({ line: 0, x: PL(), h: 0, side: -1, hit: false });
        heapFont = `500 16px ${theme.fontFamily}`;
      }
      if (width !== bounds.width) {
        width = bounds.width;
        relayout();
      }

      if (mode === "enter") {
        const d0 = drifts[0];
        if (since < 0.24) {
          if (d0)
            d0.shiver = Math.sin(since * 75) * 2.4 * smooth(0.06, 0.2, since);
        } else {
          if (d0) d0.shiver = 0;
          if (toGoal(dt, Math.max(PL() + 4, -24)) && shakeT < 0 && m.snow === 1)
            shakeT = 0;
        }
        if (shakeT > 0.1 && m.snow > 0) {
          m.snow = Math.max(0, m.snow - dt * 4.5);
          if (rand() < 0.75) {
            const s = rand() < 0.5 ? -1 : 1;
            toss(
              0,
              xd + (rand() - 0.3) * 40,
              -24 - rand() * 16,
              s * (40 + rand() * 130),
              -60 - rand() * 120,
              1 + rand() * 1.9,
            );
          }
        }
        if (since > 1.06 || api.ended) {
          m.snow = 0;
          go("work");
        }
      } else if (mode === "work") work(dt);
      else if (mode === "leave") leave(dt);
      else if (dot) ending(dt, dot);
      if (mode === "work" || mode === "enter") {
        xd = X + LEAD + m.gap * S;
        vd = v;
      }

      const d = pose(dt);
      plow(dt);
      drawWake(api.back, P);
      if (d.kick && xd < api.bounds.right)
        toss(
          k,
          xd - 15,
          -1,
          -30 - rand() * 50 + v * 0.3,
          -45 - rand() * 45,
          1.2 + rand() * 0.8,
        );

      for (let i = 0; i < wi + 1 && i < words.length; i++) {
        const w = words[i];
        if (landed.has(w)) continue;
        const gs = drop.get(w);
        if (!gs || gs[0].t < 0) continue;
        if (gs.every((g) => g.t >= 0 && (!g.T || g.t + dt >= g.T))) {
          landed.add(w);
          api.show(w);
          continue;
        }
        c.font = w.font;
        c.fillStyle = theme.fg;
        c.textBaseline = "alphabetic";
        c.textAlign = "center";
        for (const g of gs) {
          if (g.t < 0) continue;
          g.t += dt;
          const cx = w.x + g.x + g.w / 2,
            p = g.T ? clamp(g.t / g.T) : 1;
          if (p >= 1) {
            c.fillText(g.ch, cx, w.base);
            continue;
          }
          const out = 1 - (1 - p) ** 2.4;
          let y, turn;
          if (p < 0.42) {
            const q = p / 0.42;
            y = -(g.sy * (1 - q * q) + g.up * 4 * q * (1 - q));
            turn = g.turn * (1 - q * 0.62);
          } else if (p < 0.8) {
            const q = (p - 0.42) / 0.38;
            y = -6.5 * 4 * q * (1 - q);
            turn = g.turn * 0.38 * (1 - q * 1.35);
          } else {
            const q = (p - 0.8) / 0.2;
            y = 0;
            turn = -g.turn * 0.133 * (1 - q) * Math.cos(q * 4);
          }
          c.save();
          c.translate(
            cx + g.sx * (1 - out),
            w.base + y - 4.3 - Math.abs(Math.sin(turn)) * 2,
          );
          c.rotate(turn);
          c.fillText(g.ch, 0, 4.3);
          c.restore();
        }
      }
      if (dot && !dot.done && dot.t >= 0) {
        c.fillStyle = theme.fg;
        c.font = dot.w.font;
        c.textAlign = "center";
        c.fillText(".", dot.x, dot.w.base + dot.y);
      }

      for (let i = drifts.length - 1; i >= 0; i--) {
        const f = drifts[i],
          rel = f.line - k,
          at =
            rel === 0
              ? X
              : rel === 1 && exits[k] != null
                ? X + PL() - exits[k]
                : rel < 0
                  ? 1e4
                  : -1e4;
        const nose = at + (xd - X) + NOSE,
          passed =
            f.side > 0
              ? rel < 0
              : at > f.x + 24 || (api.t > 1.1 && f.line === 0 && at > f.x + 8);
        if (!f.hit && nose > f.x - (f.side > 0 ? 14 : -4)) {
          f.hit = true;
          f.hV = (f.hV || 0) + 4;
          burst(f.line, f.x, f.side > 0 ? -0.6 : 1);
        }
        spring(f, "h", passed ? 0 : 1, passed ? 3 : 7, passed ? 1 : 0.55, dt);
        if (passed && f.h < 0.03) drifts.splice(i, 1);
      }

      const lo =
        exits[k - 1] != null || (k === 0 && mode === "enter") || api.t < 1.5
          ? PL()
          : -1e4;
      const wrap = exits[k];
      drawTeam(c, P, d, k, 0, lo, wrap ?? 1e5);
      if (wrap != null) drawTeam(c, P, d, k + 1, PL() - wrap, PL(), 1e5);
      for (const f of drifts) drawDrift(c, P, f);

      const grid = blocks(c);
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.t += dt;
        if (f.y < 0) {
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          f.vy += 820 * dt;
          f.a += dt * 6;
          if (f.y >= 0) {
            f.y = 0;
            f.t = 0;
            f.land = true;
          }
        }
        if (f.land && f.t > 0.07) {
          flakes.splice(i, 1);
          continue;
        }
        const size = f.r > 1.7 && !f.land ? 2 : 1;
        grid.fill(
          grid.at(f.x),
          grid.at(base(f.line) + f.y) - size + 1,
          size,
          size,
          P.flake,
        );
      }
      return (
        mode === "leave" &&
        X > bounds.right + 8 &&
        !flakes.length &&
        !wake.length &&
        words.every((w) => landed.has(w))
      );
    },
  };
};
