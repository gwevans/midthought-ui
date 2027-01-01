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
type Circle = [x: number, y: number, radius: number];
type Paint = typeof PAINT.light;
type Group = {
  parts: [Path2D, string][];
  at?(c: Ctx): void;
  top?(c: Ctx): void;
};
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
const LEAD = 78 * S,
  NOSE = 37 * S,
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
    ink: "#1b1d22",
    rim: "#4a5260",
    coat: "#5a6372",
    white: "#ffffff",
    shade: "#d3d9e1",
    red: "#e0452c",
    wood: "#cf9350",
    rear: "#a06f38",
    snow: "#f3f7fb",
    wake: "#eaf1f8",
    edge: "#93a1b1",
    lee: "#dce6ef",
  },
  dark: {
    ink: "#0d0e10",
    rim: "#4d5766",
    coat: "#7c899c",
    white: "#f5f5f2",
    shade: "#aeb6c1",
    red: "#f0563c",
    wood: "#d79d5c",
    rear: "#a67440",
    snow: "#dfe7f0",
    wake: "#434e5b",
    edge: "#0d0e10",
    lee: "#b9c6d3",
  },
};

function smoothLoop(pts: Point[]) {
  const p = new Path2D(),
    n = pts.length;
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n],
      b = pts[i],
      c = pts[(i + 1) % n],
      d = pts[(i + 2) % n];
    p.bezierCurveTo(
      b[0] + (c[0] - a[0]) / 6,
      b[1] + (c[1] - a[1]) / 6,
      c[0] - (d[0] - b[0]) / 6,
      c[1] - (d[1] - b[1]) / 6,
      c[0],
      c[1],
    );
  }
  p.closePath();
  return p;
}

function limb(...js: Circle[]) {
  const p = new Path2D();
  for (let i = 0; i < js.length - 1; i++) {
    const [x1, y1, r1] = js[i],
      [x2, y2, r2] = js[i + 1],
      d = Math.hypot(x2 - x1, y2 - y1),
      a = Math.atan2(y2 - y1, x2 - x1);
    if (d <= Math.abs(r1 - r2) + 0.01) {
      const [x, y, r] = r1 > r2 ? js[i] : js[i + 1];
      p.moveTo(x + r, y);
      p.arc(x, y, r, 0, TAU);
      continue;
    }
    const b = Math.acos((r1 - r2) / d);
    p.moveTo(x1 + r1 * Math.cos(a + b), y1 + r1 * Math.sin(a + b));
    p.arc(x1, y1, r1, a + b, a - b + TAU);
    p.arc(x2, y2, r2, a - b, a + b);
    p.closePath();
  }
  return p;
}

const oval = (x: number, y: number, rx: number, ry: number, a = 0) => {
  const p = new Path2D();
  p.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), a, 0, TAU);
  return p;
};
const poly = (...pts: Point[]) => {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
};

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

function drawGroups(c: Ctx, groups: Group[], ink: string, halo: string) {
  c.lineJoin = c.lineCap = "round";
  if (halo)
    for (const g of groups) {
      c.save();
      g.at?.(c);
      c.strokeStyle = halo;
      c.lineWidth = 5.5;
      for (const [p] of g.parts) c.stroke(p);
      c.restore();
    }
  for (const g of groups) {
    c.save();
    g.at?.(c);
    c.strokeStyle = ink;
    c.lineWidth = 1.5;
    for (const [p] of g.parts) c.stroke(p);
    for (const [p, fill] of g.parts) {
      c.fillStyle = fill;
      c.fill(p);
    }
    g.top?.(c);
    c.restore();
  }
}

function headGroup(d: Dog, P: Paint): Group {
  const s = Math.sin(d.yaw),
    q = Math.cos(d.yaw),
    py = d.nod,
    parts: Group["parts"] = [];
  const far = s >= 0 ? 1 : -1;
  const ear = (side: number) => {
    const x = side * 5.1 * q - s * 2.2 + side * s * far * 0.9,
      flop =
        -s * d.ears * 0.95 +
        side * q * d.ears * 0.5 +
        d.flop * (side === far ? 0.8 : 1);
    const cs = Math.cos(flop),
      sn = Math.sin(flop),
      at = (u: number, v: number): Point => [
        x + u * cs - v * sn,
        -4.6 + u * sn + v * cs,
      ];
    const lean = side * q * 1.2 - s * 0.6,
      w = 3.1 + Math.abs(q) * 0.3;
    const shape = (k: number) => {
      const p = new Path2D(),
        a = at(-w * k, 1),
        t = at(lean * 1.1, -9.2 * (k * 0.9 + 0.1)),
        b = at(w * k, 1),
        m1 = at(-w * k * 0.95, -4.5 * k),
        m2 = at(w * k * 1.1, -4.5 * k);
      p.moveTo(...a);
      p.quadraticCurveTo(...m1, ...t);
      p.quadraticCurveTo(...m2, ...b);
      p.closePath();
      return p;
    };
    return shape(1);
  };
  const farEar = ear(far),
    nearEar = ear(-far);
  const cheek = (side: number) => {
    const x = side * 6.2 * q - s * 3.6,
      o = Math.abs(q) * side;
    return poly(
      [x - 3, -1],
      [x + 3, -1],
      [x + o * 3.1 - s * 1.4, 3.4],
      [x + o * 1.7 - s * 0.6, 4.1],
      [x + o * 1.7 - s * 1.8, 6.6],
      [x - o * 1 + s * 2.2, 7.2],
    );
  };
  const baseX = s * 4.6,
    tipX = s * 10.4,
    ty = 3.1 + py * (0.3 + Math.abs(s) * 0.7);
  const muzzle = limb(
    [baseX, 2.5 + py * 0.3, 4.5],
    [tipX, ty, 2.7 + 0.7 * Math.abs(q)],
  );
  const open = d.mouth;
  const jaw = limb(
    [s * 3.6, 4.8, 2.8],
    [s * 8.6, 5.6 + open * 2.7 + py * 0.6, 1.7 + Math.abs(q)],
  );
  const skull = oval(0, 0, 8.1, 7.3);
  parts.push([farEar, P.coat]);
  parts.push(
    [cheek(-far), P.white],
    [cheek(far), P.white],
    [skull, P.coat],
    [jaw, P.white],
    [muzzle, P.white],
    [nearEar, P.coat],
  );
  return {
    parts,
    at: (c: Ctx) => {
      c.translate(d.hx, d.hy);
      c.rotate(d.tilt);
      c.scale(1.1, 1.1);
    },
    top(c: Ctx) {
      c.save();
      c.clip(skull);
      c.fillStyle = P.white;
      for (const side of [-1, 1]) {
        const a = d.yaw + side * 0.66,
          cs = Math.cos(a);
        if (cs > -0.25)
          c.fill(oval(8 * Math.sin(a), 1.9, 4.6 * Math.max(0.32, cs), 5.3));
      }
      c.restore();
      if (open > 0.08) {
        c.fillStyle = P.ink;
        c.fill(
          limb(
            [s * 4.6, 5, 0.7],
            [s * 9.2, 5.3 + open * 1.2 + py * 0.6, 0.5 + open * 1.25],
          ),
        );
      }
      c.fillStyle = P.white;
      c.fill(muzzle);
      if (d.tongue > 0.05) {
        const L = (2.6 + 3.6 * Math.abs(s)) * d.tongue,
          bx = s * 8,
          by = 5.5 + open * 1.5 + py * 0.6,
          a = Math.PI / 2 + d.wind * s * 1.15 + d.lick;
        const mx = bx + Math.cos(a - 0.35 * s) * L * 0.5,
          my = by + Math.sin(a - 0.35 * s) * L * 0.5,
          ex = mx + Math.cos(a + d.lick) * L * 0.55,
          ey = my + Math.sin(a + d.lick) * L * 0.55;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(bx, by);
        c.quadraticCurveTo(mx, my, ex, ey);
        c.strokeStyle = P.red;
        c.lineWidth = 3;
        c.stroke();
        c.fillStyle = P.white;
        c.fill(muzzle);
      }
      c.strokeStyle = P.ink;
      c.lineWidth = 0.9;
      c.lineCap = "round";
      c.beginPath();
      const nx = s * 12.3,
        ny = ty - 1.5 + Math.abs(q) * 0.2;
      if (Math.abs(s) < 0.75) {
        c.moveTo(nx * 0.95, ny + 1);
        c.lineTo(s * 11, ny + 2.7);
        c.moveTo(s * 10.5 - 2.6 * q, ny + 3.3);
        c.quadraticCurveTo(s * 11 - 1.3 * q, ny + 4.5, s * 11, ny + 2.7);
        c.quadraticCurveTo(
          s * 11 + 1.3 * q,
          ny + 4.5,
          s * 10.5 + 2.6 * q,
          ny + 3.3,
        );
      } else {
        c.moveTo(s * 11.6, ty + 1.7);
        c.quadraticCurveTo(s * 8.6, ty + 2.4, s * 5.6, ty + 1.3);
      }
      c.stroke();
      c.fillStyle = P.ink;
      c.fill(oval(nx, ny, 1.75 + 0.35 * Math.abs(q), 1.5));
      for (const side of [-1, 1]) {
        const a = d.yaw + side * 0.5,
          cs = Math.cos(a);
        if (cs < 0.12) continue;
        const ex = 7.7 * Math.sin(a),
          ey = -0.9 + py * 0.2,
          rx = 1.6 * Math.min(1, cs * 1.25),
          ry = 1.85 * (1 - d.blink);
        if (d.blink > 0.6) {
          c.lineWidth = 1.1;
          c.beginPath();
          c.moveTo(ex - rx * 1.2, ey + 0.2);
          c.quadraticCurveTo(ex, ey - 1.2, ex + rx * 1.2, ey + 0.2);
          c.stroke();
          continue;
        }
        c.fillStyle = P.ink;
        c.fill(oval(ex, ey, rx, ry));
      }
    },
  };
}

function drawDog(c: Ctx, d: Dog, P: Paint, bg: string) {
  const [hx, hy] = d.hip,
    [sx, sy] = d.sho,
    len = Math.hypot(sx - hx, sy - hy),
    ux = (sx - hx) / len,
    uy = (sy - hy) / len,
    nx = uy,
    ny = -ux;
  const on = (x: number, y: number, u: number, n: number): Point => [
    x + ux * u + nx * n,
    y + uy * u + ny * n,
  ];
  const mid = (u: number, n: number): Point =>
    on((hx + sx) / 2, (hy + sy) / 2, u, n);
  const body = smoothLoop([
    on(hx, hy, -7.2, 1),
    on(hx, hy, -4, 6.6),
    mid(-3, 6 + d.arch),
    on(sx, sy, -4, 7.4),
    on(sx, sy, 5, 7),
    on(sx, sy, 8.6, 0),
    on(sx, sy, 4, -7.4),
    on(sx, sy, -4, -8.2),
    mid(-2, -4.6 + d.arch * 0.7),
    on(hx, hy, 0, -5.2),
  ]);
  const nk = on(sx, sy, 2.5, 2.5);
  const neck = limb([nk[0], nk[1], 7.6], [d.hx - 1, d.hy + 2, 6]);

  const leg = (
    f: Foot,
    hind: boolean,
    near: boolean,
  ): { parts: Group["parts"]; root: Circle } => {
    const [jx, jy] = hind ? on(hx, hy, 0, -1) : on(sx, sy, 0, -2),
      low = near ? P.white : P.shade;
    if (hind) {
      const kx = f.x - Math.cos(f.roll) * 2.6 - Math.sin(f.roll) * 7.2,
        ky = f.y - Math.cos(f.roll) * 7.2 + Math.sin(f.roll) * 2.6 - 0.5;
      const [mx, my, ax, ay] = joint(jx, jy, kx, ky, 9.8, 9.8, -1),
        px = f.x + (ax - kx),
        ppy = f.y + (ay - ky);
      return {
        parts: [
          [
            limb(
              [ax, ay, 1.9],
              [px - 0.4, ppy - 1.9, 1.7],
              [px + 2.2, ppy - 1.5, 1.6],
            ),
            low,
          ],
          [limb([mx, my, 3.5], [ax, ay, 2]), low],
          [limb([jx, jy, 6.1], [mx, my, 3.3]), near ? P.coat : P.shade],
        ],
        root: [jx, jy, 5.9],
      };
    }
    const wx = f.x - Math.sin(f.roll) * 3.4 - 0.4,
      wy = f.y - 1.7 - Math.cos(f.roll) * 3;
    const [mx, my, ax, ay] = joint(jx, jy, wx, wy, 9.6, 11, 1),
      px = f.x + (ax - wx),
      ppy = f.y + (ay - wy);
    return {
      parts: [
        [limb([jx, jy, 4.7], [mx, my, 2.9]), near ? P.coat : P.shade],
        [
          limb(
            [mx, my, 2.7],
            [ax, ay, 2],
            [px - 0.2, ppy - 1.8, 1.8],
            [px + 2.1, ppy - 1.5, 1.6],
          ),
          low,
        ],
      ],
      root: [jx, jy, 4.6],
    };
  };

  const tailPts: Circle[] = [],
    rise = on(hx, hy, -4.5, 4);
  let [tx, ty] = rise,
    a = d.tail;
  const wide = [2.8, 4.1, 5, 5.2, 4.7, 3.5, 1.2];
  for (let i = 0; i < 7; i++) {
    tailPts.push([tx, ty, a]);
    a += d.curl * (0.6 + i * 0.14) + d.wave * Math.sin(d.beat - i * 0.8) * 0.16;
    tx += Math.cos(a) * 3.3;
    ty += Math.sin(a) * 3.3;
  }
  const strip = (k: number, off: number) => {
    const L: Point[] = [],
      R: Point[] = [];
    tailPts.forEach(([x, y, t], i) => {
      const w = wide[i] * k,
        o = wide[i] * off;
      L.push([x + Math.sin(t) * (w + o), y - Math.cos(t) * (w + o)]);
      R.unshift([x - Math.sin(t) * (w - o), y + Math.cos(t) * (w - o)]);
    });
    return smoothLoop([...L, ...R]);
  };

  const fh = leg(d.feet[1], true, false),
    ff = leg(d.feet[3], false, false),
    nh = leg(d.feet[0], true, true),
    nf = leg(d.feet[2], false, true);
  const collar = on(nk[0], nk[1], 0, 0),
    cdx = d.hx - collar[0],
    cdy = d.hy - collar[1],
    cl = Math.hypot(cdx, cdy),
    vx = cdx / cl,
    vy = cdy / cl;
  const groups: Group[] = [
    { parts: fh.parts },
    { parts: ff.parts },
    {
      parts: [[strip(1, 0), P.coat]],
      top(c: Ctx) {
        c.save();
        c.clip(strip(1, 0));
        c.fillStyle = P.white;
        c.fill(strip(0.6, -0.55));
        c.fill(oval(tailPts[6][0], tailPts[6][1], 4.6, 4.6));
        c.restore();
      },
    },
    {
      parts: [
        [body, P.coat],
        [neck, P.coat],
      ],
      top(c: Ctx) {
        c.save();
        const all = new Path2D();
        all.addPath(body);
        all.addPath(neck);
        c.clip(all, "nonzero");
        c.fillStyle = P.white;
        const r = d.roll * 4;
        c.fill(
          poly(
            on(hx, hy, -9, -2.6 + r),
            on(hx, hy, 2, -2.2 + r),
            mid(-2, -0.6 + r),
            mid(0, -1.8 + r),
            mid(3.5, 0.8 + r),
            mid(5, -0.6 + r),
            on(sx, sy, -1.5, 2.4 + r),
            on(sx, sy, 0.6, 0.8 + r),
            [nk[0] + vx * 7 - vy * -1.4, nk[1] + vy * 7 + vx * 1.4],
            [d.hx + 1, d.hy + 1],
            [d.hx + 16, d.hy + 6],
            on(sx, sy, 16, -2),
            on(sx, sy, 6, -14),
            on(hx, hy, -9, -12),
          ),
        );
        c.strokeStyle = P.red;
        c.lineWidth = 2.5;
        c.lineCap = "butt";
        const a1: Point = [
            nk[0] + vx * 2.4 - vy * 9,
            nk[1] + vy * 2.4 + vx * 9,
          ],
          a2: Point = [nk[0] + vx * 2.4 + vy * 9, nk[1] + vy * 2.4 - vx * 9];
        c.beginPath();
        c.moveTo(...a2);
        c.quadraticCurveTo(nk[0] + vx * 0.2, nk[1] + vy * 0.2, ...a1);
        c.stroke();
        const g1 = on(sx, sy, -5.5, 9),
          g2 = on(sx, sy, -5, -10);
        c.beginPath();
        c.moveTo(...g1);
        c.quadraticCurveTo(...on(sx, sy, -7.2, 0), ...g2);
        c.stroke();
        c.restore();
      },
    },
    {
      parts: nf.parts,
      top(c: Ctx) {
        c.fillStyle = P.coat;
        c.fill(oval(nf.root[0], nf.root[1] - 1, 5.9, 5));
      },
    },
    {
      parts: nh.parts,
      top(c: Ctx) {
        c.fillStyle = P.coat;
        c.fill(oval(nh.root[0] - 0.6, nh.root[1] - 0.8, 6.3, 6));
      },
    },
    headGroup(d, P),
  ];
  drawGroups(c, groups, P.rim, bg);
  if (d.snow > 0) {
    const cap = (pts: Point[]) => {
      const p = smoothLoop(pts);
      c.fillStyle = P.snow;
      c.strokeStyle = P.edge;
      c.lineWidth = 1.1;
      c.fill(p);
      c.stroke(p);
    };
    const k = d.snow;
    cap([
      on(hx, hy, -5, 5.5),
      on(hx, hy, -2, 8 + 2.5 * k),
      mid(-2, 6.5 + 4 * k),
      mid(4, 7.5 + 2.5 * k),
      on(sx, sy, -3, 7),
      mid(1, 5.2),
    ]);
    c.save();
    c.translate(d.hx, d.hy);
    c.rotate(d.tilt);
    cap([
      [-4, -5.4],
      [-2.6, -8 - 2.5 * k],
      [1, -8.6 - 3 * k],
      [4, -7 - k],
      [4.4, -5],
      [0, -5.8],
    ]);
    c.restore();
  }
  return on(hx, hy, -6, 4.6);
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
    const reach = 30 * S;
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
      ph = frac(phase),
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
      mix(-22.6, -19.6, gy + trot * 0.35) -
      gy * 3.6 * cyc(0.68) -
      trot * 0.9 * Math.cos(2 * TAU * (ph - 0.25)) -
      gy * 1.2 * Math.cos(2 * TAU * (ph - 0.42));
    const shoY =
      mix(-21.6, -20.5, gy) -
      gy * 3.4 * cyc(0.2) -
      trot * 0.9 * Math.cos(2 * TAU * (ph - 0.25)) -
      gy * 1.2 * Math.cos(2 * TAU * (ph - 0.42));
    const half = 11.5 + gy * 2 * cyc(0.45);
    d.hip = [
      mix(-half, -7.5, sit),
      mix(hipY, -8, sit) + sh * Math.abs(wob(0.1)) * 0.8,
    ];
    d.sho = [
      mix(half, 6.5, sit),
      mix(shoY, -20.5, sit) + low * 5 + sh * Math.abs(wob(0.03)) * 0.8,
    ];
    const hx = mix(mix(9.2, 13.2, gy), 4.5, sit) + low * 5,
      hy =
        mix(mix(-13.5, -7.6, gy), -17, sit) +
        low * 16 -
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
        p = frac(phase + mix(a, b, g)),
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
    c.translate(x, y + m.sledY * 0.5);
    c.scale(S, S);
    c.translate(20, 0);
    c.rotate(m.sledA);
    c.translate(-20, 0);
    const runner = new Path2D(
      "M-3 -1.3H33C41 -1.3 47 -4.5 46.5 -9.5C46.1 -13 41.8 -13.3 41.4 -10.2",
    );
    const rear = new Path2D("M-3 -1.3H33C40 -1.3 44 -4 44.5 -7");
    const posts = new Path2D("M5 -1.5L3.5 -10M18 -1.5V-10M31 -1.5L32.5 -10");
    const deck = new Path2D();
    deck.roundRect(-1.5, -12, 41, 3.2, 1.4);
    c.lineJoin = c.lineCap = "round";
    const ink = (p: Path2D, w: number, col: string) => {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.stroke(p);
    };
    ink(runner, 8, th.bg);
    ink(deck, 6, th.bg);
    c.save();
    c.translate(1.6, -1.6);
    ink(rear, 2.6, P.rear);
    c.restore();
    ink(posts, 2.2, P.rear);
    ink(runner, 2.8, P.wood);
    const n = left();
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    c.font = heapFont;
    const show = heap.slice(0, Math.min(n, heap.length));
    const place = (h: HeapLetter, f: (ch: string) => void) => {
      c.save();
      c.translate(
        h.x - m.lean * (0.4 + h.r * 0.55),
        -16.6 - h.r * 9 + m.heap * (0.25 + h.r * 0.3) * 0.5,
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
    c.fillStyle = P.wood;
    c.fill(deck);
    c.restore();
  }
  let heapFont = "16px system-ui";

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
    const ridge = (pts: Point[], y: number) => {
      const p = new Path2D(),
        a = pts[0],
        b = pts.at(-1)!;
      p.moveTo(a[0] - 7, y + 2);
      p.lineTo(a[0] - 7, y);
      p.quadraticCurveTo(a[0] - 3, y, a[0], a[1]);
      for (let i = 1; i < pts.length - 1; i++)
        p.quadraticCurveTo(
          ...pts[i],
          (pts[i][0] + pts[i + 1][0]) / 2,
          (pts[i][1] + pts[i + 1][1]) / 2,
        );
      p.lineTo(...b);
      p.quadraticCurveTo(b[0] + 4, b[1], b[0] + 4, y + 2);
      return p;
    };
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
      c.fillStyle = P.wake;
      c.strokeStyle = P.edge;
      c.lineWidth = 1.1;
      for (const run of runs)
        if (run.length > 2) {
          const p = ridge(run, y);
          c.fill(p);
          c.stroke(p);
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
    const fx =
      Math.abs(m.turn) < 0.5
        ? 0.5 * (m.turn < 0 ? -1 : 1)
        : clamp(m.turn, -1.06, 1.06);
    const ux = d.sho[0] - d.hip[0],
      uy = d.sho[1] - d.hip[1],
      ul = Math.hypot(ux, uy);
    const rx = d.hip[0] + (-6.4 * ux + 4.4 * uy) / ul,
      ry = d.hip[1] + (-6.4 * uy - 4.4 * ux) / ul;
    const ax = sx + 43 * S,
      ay = sy - 10.5 * S + m.sledY * 0.5,
      bx = dx + rx * S * fx,
      by = dy + ry * S;
    const slack = Math.max(
        0,
        (mode === "push" || mode === "proud" || mode === "back" ? 40 : 27) * S -
          Math.hypot(bx - ax, by - ay),
      ),
      sag = Math.min(y - 1 - (ay + by) / 2, slack * 1.3 + 0.5);
    const rope = () => {
      c.beginPath();
      c.moveTo(ax, ay);
      c.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag * 1.6, bx, by);
    };
    c.lineCap = "round";
    rope();
    c.strokeStyle = P.red;
    c.lineWidth = 1.7;
    c.stroke();
    c.save();
    c.translate(dx, dy);
    c.scale(S * fx, S);
    drawDog(c, d, P, th.bg);
    c.restore();
    c.restore();
  }

  function drawDrift(c: Ctx, P: Paint, f: Drift) {
    const y = base(f.line) + 1.5,
      h = Math.max(0, f.h),
      sq = 1 + (1 - h) * 0.15;
    c.save();
    c.translate(f.x + (f.shiver || 0), y);
    c.scale(f.side * sq * 0.93, h * 0.95);
    const p = new Path2D(
      "M-45 0C-46 -12 -38 -21 -27 -23C-22 -37 -9 -44 4 -43C13 -42 19 -37 22 -30C34 -30 44 -18 45 0",
    );
    const lee = new Path2D(
      "M4 -43C13 -42 19 -37 22 -30C34 -30 44 -18 45 0H30C34 -10 29 -19 18 -20C8 -22 12 -34 4 -43Z",
    );
    c.fillStyle = P.snow;
    c.fill(p);
    c.fillStyle = P.lee;
    c.fill(lee);
    c.strokeStyle = P.edge;
    c.lineWidth = 1.3;
    c.lineJoin = c.lineCap = "round";
    c.stroke(p);
    c.restore();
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
        const q = f.r * (f.land ? 1 - f.t / 0.09 : 1);
        c.save();
        c.translate(f.x, base(f.line) + f.y - q * 0.5);
        c.rotate(f.a);
        c.beginPath();
        c.arc(0, 0, q, 0.4, 4.2);
        c.arc(q * 0.9, -q * 0.35, q * 0.62, 3.6, 7.6);
        c.closePath();
        c.fillStyle = P.snow;
        c.strokeStyle = P.edge;
        c.lineWidth = 1.6;
        c.stroke();
        c.fill();
        c.restore();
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
