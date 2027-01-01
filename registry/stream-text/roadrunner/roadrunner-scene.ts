import {
  clamp,
  mix,
  smooth,
  type Scene,
  type SceneLine,
  type SceneWord,
} from "@/registry/stream-text/scene/scene";

type Ctx = CanvasRenderingContext2D;
type Point = [x: number, y: number];
type Paint = typeof LIGHT;
type Paw = { x: number; y: number; a?: number; toe?: number };
type Step = Paw & { from: number; to: number; n: number; go: boolean };
type Part = keyof typeof BLANK;
type Pose = Record<Part, number> & {
  hidden?: boolean;
  snap?: boolean;
  tap?: boolean;
  puff?: number;
};
type Gaze = Partial<Record<Part, number>> & {
  view: boolean;
  face: number;
  peck?: boolean;
  tap?: boolean;
};
type BirdState = Record<Part, number> & {
  x: number;
  y: number;
  face: number;
  feet: Paw[];
  hop?: number;
  front?: boolean;
  turn?: number;
  lid?: number;
  whip?: number;
  puff?: number;
  lag?: number;
  smear?: Paw[][] | null;
};
type Lobe = { a: number; d: number; r: number; die: number; bite: number };
type Blob = { x: number; y: number; r: number; fade: number; bite: number };
type Dust = {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  life: number;
  rise: number;
  age: number;
  spin: number;
  floor: number;
  lobes: Lobe[];
  front?: boolean;
  lift?: number;
};
type Feather = {
  x0: number;
  x: number;
  y: number;
  a: number;
  t: number;
  wait: number;
  land: number;
};
type Echo = { x: number; v: number; y: number; phase: number };
type Nudge = {
  x: number;
  y: number;
  a: number;
  vx: number;
  vy: number;
  va: number;
};

const TAU = Math.PI * 2,
  SIZE = 0.92,
  STAND = 32,
  GRIP = 11000;
const LIGHT = {
  back: "#8f6c4a",
  dark: "#4b3526",
  cream: "#f6ead4",
  ink: "#35261b",
  leg: "#6f675e",
  far: "#9a9085",
  bill: "#3f352e",
  blue: "#2b84cc",
  orange: "#f0662a",
  dust: "#eee3cf",
  shade: "#d3bf9e",
  soot: [150, 124, 90],
};
const DARK = {
  back: "#a88561",
  dark: "#705239",
  cream: "#f4e7cf",
  ink: "#2e2018",
  leg: "#b3a999",
  far: "#7d746a",
  bill: "#8d8277",
  blue: "#3f9be6",
  orange: "#ff7a3a",
  dust: "#6e604d",
  shade: "#4d4235",
  soot: [176, 158, 130],
};

const BLANK = {
  hip: 21.5,
  shift: 0,
  pitch: 0.5,
  nx: 6,
  ny: -9,
  head: 0,
  crest: 0.45,
  tail: -0.1,
  fan: 0.12,
  wing: 0,
  beak: 0,
  long: 1,
  tall: 1,
};
const POSE = {
  stand: BLANK,
  run: {
    hip: 17,
    shift: 0,
    pitch: 0.02,
    nx: 12,
    ny: -3.5,
    head: 0.04,
    crest: 0,
    tail: 0.03,
    fan: 0,
    wing: 0,
    beak: 0,
    long: 1.1,
    tall: 0.95,
  },
  brake: {
    hip: 15.5,
    shift: -11,
    pitch: 0.72,
    nx: 2,
    ny: -10,
    head: 0.12,
    crest: 1,
    tail: 0.95,
    fan: 1,
    wing: 1,
    beak: 0.5,
    long: 0.95,
    tall: 1.04,
  },
  coil: {
    hip: 12.5,
    shift: -9,
    pitch: -0.14,
    nx: 8,
    ny: -3,
    head: 0.02,
    crest: 0.1,
    tail: 0.42,
    fan: 0.1,
    wing: 0.12,
    beak: 0,
    long: 0.9,
    tall: 0.95,
  },
  alert: {
    hip: 23.5,
    shift: 0,
    pitch: 0.7,
    nx: 5,
    ny: -11.5,
    head: -0.08,
    crest: 1,
    tail: 0.35,
    fan: 0.25,
    wing: 0.05,
    beak: 0,
    long: 0.96,
    tall: 1.05,
  },
};

const path = (c: Ctx, x: number, y: number, ...curves: number[][]) => {
  c.beginPath();
  c.moveTo(x, y);
  for (const [x1, y1, x2, y2, x3, y3] of curves)
    if (x3 !== undefined) c.bezierCurveTo(x1, y1, x2, y2, x3, y3);
    else if (x2 !== undefined) c.quadraticCurveTo(x1, y1, x2, y2);
    else c.lineTo(x1, y1);
  c.closePath();
};
const turned = (c: Ctx, x: number, y: number, a: number, draw: () => void) => {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  draw();
  c.restore();
};

function footAt(p: number, fast: number) {
  p = ((p % 1) + 1) % 1;
  const reach = mix(13, 21, fast),
    stance = mix(0.5, 0.34, fast);
  if (p < stance)
    return {
      x: mix(reach, -reach, p / stance),
      y: 0,
      a: mix(-0.15, 0.5, smooth(0.5, 1, p / stance)),
    };
  const s = (p - stance) / (1 - stance),
    back = Math.sin(s * Math.PI);
  return {
    x: mix(-reach, reach, s * s * (3 - 2 * s)) - back * 3,
    y: back * mix(7, 9, fast) + Math.sin(clamp(s * 2) * Math.PI) * 2,
    a: mix(1.5, -0.35, smooth(0.1, 0.95, s)),
  };
}

function leg(
  c: Ctx,
  k: Paint,
  hx: number,
  hy: number,
  foot: Paw,
  far: boolean,
  bulk = 1,
) {
  const A = 11.5,
    B = 14,
    dx = foot.x - hx,
    dy = -foot.y - hy,
    d = clamp(Math.hypot(dx, dy), 4, A + B - 0.2);
  const aim = Math.atan2(dy, dx),
    bend = Math.acos(clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1));
  const hock = Math.min(aim + bend, 2.75),
    ax = hx + Math.cos(hock) * A,
    ay = hy + Math.sin(hock) * A;
  const fx = hx + Math.cos(aim) * d,
    fy = hy + Math.sin(aim) * d;
  const nx = -(ay - hy) / A,
    ny = (ax - hx) / A;
  c.strokeStyle = far ? k.far : k.leg;
  c.lineCap = c.lineJoin = "round";
  c.lineWidth = 1.7 * bulk;
  c.beginPath();
  c.moveTo(ax, ay);
  c.lineTo(fx, fy - 0.6);
  c.stroke();
  c.lineWidth = 1.35 * bulk;
  turned(c, fx, fy - 0.7, foot.a || 0, () => {
    c.beginPath();
    c.moveTo(-3.6, 0.3);
    c.lineTo(0, -0.3);
    c.lineTo(5.4, 0.4);
    c.moveTo(0.4, -0.2);
    c.lineTo(4.2, -1.5 + (foot.toe || 0));
    c.stroke();
  });
  c.fillStyle = far ? k.dark : k.back;
  path(
    c,
    hx + nx * 3.6,
    hy + ny * 3.6,
    [
      hx + nx * 3.2 + (ax - hx) * 0.5,
      hy + ny * 3.2 + (ay - hy) * 0.5,
      ax + nx * 0.9,
      ay + ny * 0.9,
    ],
    [ax - nx * 0.9, ay - ny * 0.9],
    [
      hx - nx * 3.6 + (ax - hx) * 0.5,
      hy - ny * 3.6 + (ay - hy) * 0.5,
      hx - nx * 3.8,
      hy - ny * 3.8,
    ],
  );
  c.fill();
}

function tail(c: Ctx, k: Paint, b: BirdState) {
  const lag = b.lag || 0;
  for (const [off, len] of [
    [1, 25],
    [-1, 26],
    [0.5, 30],
    [-0.45, 31],
    [0, 34],
  ]) {
    const a = off * (0.05 + b.fan * 0.3);
    turned(c, 0, 0, a, () => {
      const q = lag * len * 0.35;
      c.fillStyle = k.dark;
      path(
        c,
        1,
        -1.5,
        [-len * 0.5, -2 + q * 0.25, -len * 0.95, -2.5 + q],
        [-len - 2.6, -1.4 + q, -len - 1, 1.4 + q],
        [-len * 0.5, 1.9 + q * 0.25, 1, 1.5],
      );
      c.fill();
    });
  }
}

function wing(c: Ctx, k: Paint, open: number, far: boolean) {
  const n = 6;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1),
      a = mix(-0.03 + u * 0.13, -0.35 + u * 1.15, open),
      len = mix(17.5 - i * 1.7, 17 - Math.abs(i - 2) * 1.1, open);
    turned(c, mix(0, -2.5, open), mix(-1.5 + i * 0.75, 0, open), a, () => {
      c.fillStyle = k.dark;
      path(
        c,
        1.5,
        -1.7,
        [-len * 0.5, -2.6, -len, -1.3],
        [-len - 0.9, 0.4, -len + 1, 1.3],
        [-len * 0.5, 2.3, 1.5, 1.7],
      );
      c.fill();
    });
  }
  c.fillStyle = far ? k.dark : k.back;
  path(
    c,
    3.4,
    -0.4,
    [3.2, -3.4, -2, -3.4, -6, -1.8],
    [-7, 0.6, -5, 2.6],
    [-1, 3.8, 3.4, 3, 3.4, -0.4],
  );
  c.fill();
}

function crest(c: Ctx, k: Paint, up: number, lag: number) {
  for (const [i, x, y, len, at] of [
    [0, -3.6, -1.6, 6.5, 0.1],
    [1, -2.6, -2.8, 7.8, 0.35],
    [2, -1, -3.6, 8, 0.62],
    [3, 0.8, -3.8, 6.8, 0.9],
    [4, 2.2, -3.4, 4.6, 1.12],
  ]) {
    turned(c, x, y, 0.12 + up * at * 1.25 + lag * (0.5 + i * 0.1), () => {
      c.fillStyle = k.dark;
      path(
        c,
        1.8,
        1.6,
        [-1, -1.6, -len * 0.7, -1.3, -len, -0.4],
        [-len * 0.5, 0.8, -1.6, 1.4],
      );
      c.fill();
    });
  }
}

function headSide(c: Ctx, k: Paint, b: BirdState) {
  crest(c, k, b.crest, b.whip || 0);
  const gape = b.beak * 0.42;
  turned(c, 3.6, 1.1, gape, () => {
    c.fillStyle = k.bill;
    path(c, -1, -0.9, [4, -0.7, 8.2, 0.2], [4.5, 1.5, -1, 1.7]);
    c.fill();
  });
  c.fillStyle = k.bill;
  turned(c, 3.4, 0, -gape * 0.35, () => {
    path(
      c,
      -1,
      -2.2,
      [4, -2.6, 9.4, -2.1, 10.6, 1.9],
      [8.9, 0.9, 4, 0.9, -1, 1.1],
    );
    c.fill();
  });
  c.fillStyle = k.back;
  path(
    c,
    4.4,
    -1.2,
    [3.4, -4.6, -1.6, -5.3, -4.4, -2.6],
    [-6.2, -0.6, -5.4, 3.4, -2, 4],
    [1.4, 4.3, 4.6, 2.6, 4.4, -1.2],
  );
  c.fill();
  c.fillStyle = k.cream;
  path(
    c,
    4.3,
    0.9,
    [2, 1.4, -1, 1.9, -4, 3.1],
    [-2, 4.4, 1.4, 4.3, 3.2, 2.8],
    [4, 2.2, 4.3, 1.6, 4.3, 0.9],
  );
  c.fill();
  c.fillStyle = k.blue;
  path(c, 1.2, -1.9, [-0.6, -2.1, -2.4, -1.5], [-2.2, 0, 0.8, 0.6]);
  c.fill();
  c.fillStyle = k.orange;
  path(c, -2.3, -1.6, [-4.4, -1.4, -6.2, 0.6], [-4, 0.9, -2.1, 0.1]);
  c.fill();
  eye(c, k, 1.7, -1, b.lid || 0, 1.75);
}

function eye(
  c: Ctx,
  k: Paint,
  x: number,
  y: number,
  lid: number,
  r: number,
  look = 0.25,
) {
  c.fillStyle = k.ink;
  c.beginPath();
  c.arc(x, y, r + 0.45, 0, TAU);
  c.fill();
  c.fillStyle = "#ffe9a8";
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
  c.fillStyle = "#17110c";
  c.beginPath();
  c.arc(x + look, y, r * 0.62, 0, TAU);
  c.fill();
  if (lid > 0.05) {
    c.fillStyle = k.back;
    c.beginPath();
    c.arc(
      x,
      y,
      r + 0.45,
      Math.PI * (1.5 - lid * 1.0),
      Math.PI * (1.5 + lid * 1.0),
    );
    c.fill();
    if (lid > 0.8) {
      c.strokeStyle = k.ink;
      c.lineWidth = 0.7;
      c.beginPath();
      c.arc(x, y - 0.4, r, 0.35, Math.PI - 0.35);
      c.stroke();
    }
  }
}

function headFront(c: Ctx, k: Paint, b: BirdState) {
  for (const [a, len] of [
    [-0.95, 6],
    [0.95, 6],
    [-0.5, 8],
    [0.5, 8],
    [0, 9],
  ])
    turned(
      c,
      a * 2.2,
      -3,
      a * (0.5 + b.crest * 0.5) + (b.whip || 0) * 0.6,
      () => {
        c.fillStyle = k.dark;
        path(
          c,
          -1.7,
          1,
          [-1.4, -len * 0.6, 0.2, -len],
          [1.5, -len * 0.5, 1.7, 1],
        );
        c.fill();
      },
    );
  c.fillStyle = k.back;
  path(
    c,
    0,
    -5,
    [4.6, -5, 5.8, -1.6, 5, 1],
    [4.2, 4, 2, 4.8, 0, 4.8],
    [-2, 4.8, -4.2, 4, -5, 1],
    [-5.8, -1.6, -4.6, -5, 0, -5],
  );
  c.fill();
  c.fillStyle = k.cream;
  path(
    c,
    -4,
    2,
    [-2, 1, 2, 1, 4, 2],
    [3, 4.8, 1, 4.9, 0, 4.9],
    [-1, 4.9, -3, 4.8, -4, 2],
  );
  c.fill();
  for (const s of [-1, 1]) {
    c.fillStyle = k.blue;
    path(
      c,
      3.2 * s,
      -2.6,
      [5.2 * s, -2.8, 5.5 * s, -0.9],
      [4.6 * s, 0.6, 3 * s, 0.3],
    );
    c.fill();
    c.fillStyle = k.orange;
    path(
      c,
      5.4 * s,
      -1,
      [6 * s, 1, 4.4 * s, 2.4],
      [3.8 * s, 0.9, 4.4 * s, -0.2],
    );
    c.fill();
    eye(c, k, 2.7 * s, -1.1, b.lid || 0, 1.7, -0.3 * s);
  }
  c.fillStyle = k.bill;
  path(
    c,
    -1.5,
    -0.4,
    [0, -1.5, 1.5, -0.4],
    [1.5, 2.4, 0.2, 5.6],
    [-1.3, 2.6, -1.5, -0.4],
  );
  c.fill();
  c.strokeStyle = k.cream;
  c.lineWidth = 0.45;
  c.beginPath();
  c.moveTo(-0.9, 1);
  c.quadraticCurveTo(0, 1.8, 0.9, 1);
  c.stroke();
}

function bird(c: Ctx, k: Paint, b: BirdState) {
  c.save();
  c.translate(b.x, b.y - (b.hop || 0));
  const face = Math.max(0.6, Math.abs(b.face ?? 1)) * (b.face < 0 ? -1 : 1),
    front = b.front || Math.abs(face) < 0.8;
  c.scale(face * SIZE, SIZE);
  const hx = b.shift,
    hy = -b.hip,
    lx = hx + 1,
    ly = hy + 1.5;
  if (b.smear) for (const s of b.smear) swept(c, k, lx, ly, s);
  leg(c, k, lx + 1.2, ly, b.feet[1], true);
  const co = Math.cos(b.pitch),
    si = Math.sin(b.pitch),
    at = (x: number, y: number): Point => [
      hx + x * b.long * co + y * b.tall * si,
      hy - x * b.long * si + y * b.tall * co,
    ];
  const [rx, ry] = at(-9, -0.5),
    [sx, sy] = at(5, -2.5);
  turned(c, rx, ry, b.tail, () => tail(c, k, b));
  if (b.wing > 0.1)
    turned(c, sx + 2, sy - 1, -b.pitch + b.wing * 2.1, () =>
      wing(c, k, b.wing, true),
    );
  const [ux, uy] = at(6, -5),
    [vx, vy] = at(9.5, 2),
    [mx, my] = at(9, -1),
    px = mx + b.nx,
    py = my + b.ny;
  const ha = b.head,
    hc = Math.cos(ha),
    hs = Math.sin(ha),
    nape = [px - 4.2 * hc + 1 * hs, py - 4.2 * hs - 1 * hc],
    chin = [px + 0.6 * hc - 3.6 * hs, py + 0.6 * hs + 3.6 * hc];
  const p = (x: number, y: number) => at(x, y);
  const body = () =>
    path(
      c,
      ...p(-11.5, -1),
      [...p(-7, -5.5), ...p(0, -7), ux, uy],
      [...mid(ux, uy, nape[0], nape[1], 0.5, 1.1), ...nape],
      chin,
      [...mid(vx, vy, chin[0], chin[1], 0.55, 1.4), vx, vy],
      [...p(9, 6.4 + (b.puff || 0)), ...p(0, 7.4), ...p(-6, 3.4)],
      [...p(-8.5, 2), ...p(-11.5, -1)],
    );
  leg(c, k, lx, ly, b.feet[0], false);
  body();
  c.fillStyle = k.back;
  c.fill();
  c.save();
  body();
  c.clip();
  c.fillStyle = k.cream;
  path(
    c,
    ...p(-8, 2.2),
    [...p(0, 2.6), ...p(5, 1.6), ...p(7.4, -1.6)],
    [
      ...mid(
        ...p(7.4, -1.6),
        (nape[0] + chin[0]) / 2,
        (nape[1] + chin[1]) / 2,
        0.5,
        0.4,
      ),
      chin[0] - 0.6 * hc,
      chin[1] - 2,
    ],
    [chin[0] + 6, chin[1] + 2],
    [vx + 8, vy + 4],
    [...p(8, 12)],
    [...p(-8, 9)],
  );
  c.fill();
  c.strokeStyle = k.ink;
  c.lineCap = "round";
  c.lineWidth = 1;
  c.beginPath();
  const nx = chin[0] - vx,
    ny = chin[1] - vy,
    nl = Math.hypot(nx, ny) || 1;
  for (const [u, o] of [
    [0.1, 2.4],
    [0.42, 1.4],
    [0.72, 2.2],
  ]) {
    const x = vx + nx * u + (ny / nl) * o,
      y = vy + ny * u - (nx / nl) * o;
    c.moveTo(x, y);
    c.lineTo(x + (nx / nl) * 1.9, y + (ny / nl) * 1.9);
  }
  c.stroke();
  c.restore();
  turned(c, sx, sy + 0.6, -b.pitch - 0.02 + b.wing * 1.6, () =>
    wing(c, k, b.wing, false),
  );
  c.save();
  c.translate(px, py);
  if (b.turn) c.scale(b.turn / (front ? Math.abs(face) : 1), 1);
  c.rotate(ha);
  if (front) headFront(c, k, b);
  else headSide(c, k, b);
  c.restore();
  c.restore();
}
const mid = (
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  t: number,
  bow: number,
): Point => [
  mix(x0, x1, t) + (y1 - y0) * 0.12 * bow,
  mix(y0, y1, t) - (x1 - x0) * 0.12 * bow,
];

function swept(c: Ctx, k: Paint, hx: number, hy: number, feet: Paw[]) {
  const n = feet.length,
    last = feet[n - 1];
  c.lineCap = "round";
  c.strokeStyle = k.far;
  for (const [i, w] of [
    [1, 1.1],
    [3, 0.8],
  ]) {
    const f = feet[i];
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(mix(hx, f.x, 0.45) - 2, mix(hy, -f.y, 0.5));
    c.lineTo(f.x, -f.y - 0.6);
    c.stroke();
  }
  for (const [lift, w] of [
    [0.4, 1.3],
    [2.6, 0.8],
    [5, 0.55],
  ]) {
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(feet[0].x, -feet[0].y - lift);
    for (let i = 1; i < n - 1; i++)
      c.quadraticCurveTo(
        feet[i].x,
        -feet[i].y - lift,
        (feet[i].x + feet[i + 1].x) / 2,
        -(feet[i].y + feet[i + 1].y) / 2 - lift,
      );
    if (w > 1) c.lineTo(last.x, -last.y - lift);
    c.stroke();
  }
}

function bitten(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  bx: number,
  by: number,
  br: number,
) {
  const D = Math.hypot(bx - x, by - y);
  if (r <= 0.2 || br >= D + r) return;
  c.beginPath();
  if (D >= r + br) c.arc(x, y, r, 0, TAU);
  else {
    const to = Math.atan2(by - y, bx - x),
      a = (r * r - br * br + D * D) / (2 * D),
      al = Math.acos(clamp(a / r, -1, 1)),
      ga = Math.acos(clamp((D - a) / br, -1, 1));
    c.arc(x, y, r, to + al, to - al + TAU);
    c.arc(bx, by, br, to + Math.PI + ga, to + Math.PI - ga, true);
  }
  c.fill();
}

function puff(c: Ctx, k: Paint, d: Dust) {
  const grow =
      d.r *
      (1 - (1 - clamp(d.age / d.rise)) ** 3) *
      (1 + 0.12 * clamp(d.age / d.life)),
    lobes: Blob[] = [];
  for (const l of d.lobes) {
    const fade = clamp((d.age - l.die * d.life) / (d.life * (1 - l.die))),
      a = l.a + d.spin * d.age,
      out = l.d * (1 + fade * 0.5);
    const r = grow * l.r * (1 - fade * 0.45);
    lobes.push({
      x: d.x + Math.cos(a) * out * grow,
      y: Math.min(d.y + Math.sin(a) * out * grow * 0.82, d.floor + 6 - r),
      r,
      fade,
      bite: l.bite,
    });
  }
  const cut = (l: Blob): [number, number, number] => [
    l.x + Math.cos(l.bite) * l.r * (1.35 - 1.3 * l.fade),
    l.y + Math.sin(l.bite) * l.r * (1.35 - 1.3 * l.fade),
    l.r * (0.35 + 0.75 * l.fade),
  ];
  c.fillStyle = k.shade;
  for (const l of lobes) bitten(c, l.x, l.y, l.r, ...cut(l));
  c.fillStyle = k.dust;
  for (const l of lobes)
    bitten(c, l.x - l.r * 0.14, l.y - l.r * 0.17, l.r * 0.78, ...cut(l));
}

function plume(c: Ctx, k: Paint, f: Feather) {
  turned(c, f.x, f.y, f.a, () => {
    c.fillStyle = k.back;
    path(
      c,
      -7.5,
      0.6,
      [-4, -4, 4, -4.6, 9, -2.4],
      [6, 1.6, -2, 3.2, -7.5, 0.6],
    );
    c.fill();
    c.fillStyle = k.dark;
    path(
      c,
      -6,
      -0.6,
      [-2, -4, 3, -3.9, 5.4, -3.3],
      [4, -1.4, -1, -0.2, -6, 0.4],
    );
    c.fill();
    c.fillStyle = k.cream;
    path(
      c,
      5.4,
      -3.5,
      [7.6, -3.3, 9, -2.4],
      [7.6, -0.8, 5.6, 0.2],
      [6.3, -1.6, 5.4, -3.5],
    );
    c.fill();
    c.strokeStyle = k.leg;
    c.lineWidth = 0.7;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(-11, 1.6);
    c.quadraticCurveTo(-2, 0.2, 6.4, -1.9);
    c.stroke();
  });
}

const FEEL = {
  hip: [420, 30],
  shift: [420, 32],
  pitch: [380, 30],
  nx: [620, 38],
  ny: [620, 38],
  head: [700, 40],
  crest: [260, 17],
  tail: [150, 15],
  fan: [220, 22],
  wing: [320, 26],
  beak: [500, 40],
  long: [520, 30],
  tall: [520, 30],
};

const PARTS = Object.keys(FEEL) as Part[];
const QUICK = [1700, 66];

const step = (x: number): Step => ({
  x,
  y: 0,
  n: 0,
  from: x,
  to: x,
  go: false,
});

export const roadrunnerScene: Scene = (api) => {
  const { rand } = api;
  const done = new Set<SceneWord>(),
    seen = new Map<SceneWord, number>();
  const see = (w: SceneWord) => {
    if (!seen.has(w)) seen.set(w, api.t);
  };
  const body = {} as Record<Part, { at: number; v: number }>;
  for (const key of PARTS) body[key] = { at: BLANK[key], v: 0 };
  const some = (a: number, b: number) => a + (b - a) * rand();
  let dusts: Dust[] = [],
    fronts: Dust[] = [],
    feather: Feather | null = null;
  let mode = "far",
    since = 0,
    x = 0,
    v = 0,
    li = 0,
    edge = -1e4,
    goal = 0,
    face = 1,
    facing = 1,
    phase = 0,
    waited = 0;
  let front = false,
    turn = 1,
    lid = 0,
    whip = 0,
    whipV = 0,
    laid = 0,
    bonus = 0,
    act = 0,
    nextBlink = 1.5,
    swipe: Paw[][] | null = null,
    grit = 0,
    pecked = -1,
    head: SceneLine | undefined,
    echo: Echo | null = null,
    ready = false,
    leaving = false,
    hop = 0;
  const hits = new Map<SceneWord, Nudge>();
  let feet: Step[] = [step(0), step(0)],
    ground = 21.5,
    breath = 0;

  const set = (next: string) => {
    mode = next;
    since = 0;
  };
  const line = () => api.lines[li];
  const exitAt = () =>
    Math.min(
      api.bounds.right + 60,
      Math.max(api.bounds.width, line()?.x1 ?? 0) + 60,
    );
  const entryAt = () => Math.max(api.bounds.left - 50, -460);

  function kick(px: number, r: number, o: Partial<Dust> = {}) {
    const n = r > 8 ? 7 : r > 5 ? 5 : 4,
      lobes = [],
      base = some(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = base + i * 2.4;
      lobes.push({
        a,
        d: i ? some(0.42, 0.66) : 0.05,
        r: i ? some(0.34, 0.56) : 0.66,
        die: i ? some(0.28, 0.62) : 0.6,
        bite: some(0.2, 2.6),
      });
    }
    lobes.sort((a, b) => Math.sin(a.a) * a.d - Math.sin(b.a) * b.d);
    (o.front ? fronts : dusts).push({
      x: px,
      y: ground - r * (o.lift ?? 0.55),
      r,
      vx: some(-20, 20),
      vy: -some(8, 26),
      life: some(0.42, 0.6),
      rise: 0.12,
      age: 0,
      spin: some(-2.6, -1),
      floor: ground,
      lobes,
      ...o,
    });
  }

  function trail(a: number, b: number) {
    const s = clamp(v / 1300, 0.35, 1);
    while (laid < b) {
      const swell = 0.82 + 0.3 * Math.sin(laid / 17) * Math.sin(laid / 41 + li),
        age = 0.025 + (b - laid) / Math.max(500, v),
        size = s * swell;
      kick(laid - 9, some(9, 11.5) * size, {
        lift: some(0.25, 0.5),
        vx: v * some(0.02, 0.07),
        vy: -some(3, 12),
        life: some(0.4, 0.52),
        rise: 0.1,
        age,
      });
      if (rand() < 0.42)
        kick(laid - 12, some(10.5, 15) * size, {
          lift: some(0.8, 1.1),
          vx: v * some(0.04, 0.12),
          vy: -some(14, 44) * s,
          life: some(0.44, 0.6),
          rise: 0.14,
          age,
        });
      laid += some(8, 12);
    }
  }

  const burst = (px: number, n: number, dir: number, size: number) => {
    for (let i = 0; i < n; i++)
      kick(px + dir * i * some(4, 9), size * some(0.65, 1.1), {
        lift: some(0.3, 1.5),
        vx: dir * some(40, 210),
        vy: -some(10, 60),
        life: some(0.42, 0.62),
        rise: some(0.08, 0.16),
      });
  };

  function reveal() {
    const live = line();
    for (const w of api.words) {
      if (done.has(w)) continue;
      if (!live || w.line > li) break;
      const f = w.line < li ? 1 : clamp((edge - w.x) / w.w);
      if (f > 0) see(w);
      if (f >= 1) {
        done.add(w);
        api.clear(w);
      } else if (f > 0) api.wipe(w, 0, f);
    }
  }

  function relayout() {
    const todo = api.words.find((w) => !done.has(w)) ?? api.words.at(-1);
    if (!todo) return;
    li = todo.line;
    edge = done.has(todo) ? line().x1 : Math.min(todo.x, line().x1);
    for (const w of api.words)
      if (!done.has(w)) {
        seen.delete(w);
        api.show(w, false);
      }
    if (leaving) return;
    goal = x = laid = Math.min(edge + STAND, api.bounds.right - 34);
    bonus = edge + STAND - x;
    v = 0;
    set("still");
    plant(-3, 4);
  }

  const plant = (a: number, b: number) => {
    feet = [step(a), step(b)];
  };
  const stopAt = () => {
    const want = line().x1 + STAND;
    goal = Math.min(want, api.bounds.right - 34);
    bonus = want - goal;
  };
  const ahead = () => {
    const l = line();
    if (!l) return 0;
    let n = Math.max(0, l.x1 - Math.max(edge, l.x0));
    for (let i = li + 1; i < api.lines.length; i++)
      n += api.lines[i].x1 - api.lines[i].x0;
    return n;
  };

  function launch() {
    burst(x + 2, 6, -0.6, 11);
    kick(x + 6, 9, { vx: 60, lift: 0.5 });
    set("run");
    v = 420;
    phase = 0.1;
    laid = x - 4;
    front = false;
    facing = face = 1;
    body.long.at = 1.22;
    body.tall.at = 0.84;
  }

  function ride(dt: number): boolean {
    const l = line(),
      through = leaving || (l && l.full && api.lines[li + 1]),
      late = ahead();
    const cruise = leaving
      ? 3000
      : through && x > l.x1
        ? 2900
        : l && x < l.x0 - 90
          ? 3200
          : clamp(1150 + late * 1.15, 1150, 2300);
    if (!through) {
      stopAt();
      const rem = goal - x;
      if (rem <= (v * v) / (2 * Math.max(GRIP, v * 10)) + v * dt) {
        grit = 0;
        set("brake");
        return true;
      }
    }
    v =
      v > cruise
        ? Math.max(cruise, v - 24000 * dt)
        : Math.min(cruise, v + 15000 * dt);
    x += v * dt;
    if (through && x > (leaving ? api.bounds.right + 90 : exitAt())) {
      trail(laid, Math.min(x, api.bounds.right + 20));
      if (leaving) {
        set("gone");
        return false;
      }
      echo = { x, v: Math.max(v, 2600), y: ground, phase };
      reveal();
      for (const w of api.words)
        if (w.line === li && !done.has(w)) {
          done.add(w);
          see(w);
          api.clear(w);
        }
      li++;
      ground = line().base;
      edge = -1e4;
      x = laid = entryAt();
      v = Math.max(v, 2600);
      return false;
    }
    trail(laid, x);
    return false;
  }

  function slide(dt: number) {
    const rem = Math.max(0, goal - x),
      pull = Math.max(GRIP * 0.6, (v * v) / (2 * Math.max(3, rem)));
    const was = v;
    v = Math.max(0, v - pull * dt);
    x = Math.min(goal, x + ((was + v) / 2) * dt);
    trail(laid, x - 6);
    if (v > 90) {
      grit += dt * 60;
      while (grit > 0) {
        grit -= 1;
        kick(x + some(13, 20), some(4.5, 8.5), {
          front: true,
          lift: some(0.3, 0.8),
          vx: v * some(0.25, 0.5),
          vy: -some(6, 46),
          life: some(0.34, 0.52),
          rise: 0.1,
          spin: some(1, 3),
        });
      }
    }
    if (rem < 0.6 || v < 12) {
      x = goal;
      v = 0;
      plant(5, 9);
      set("still");
      act = 0;
      pecked = -1;
      waited = 0;
    }
  }

  function gaze(s: number): Gaze {
    const o: Gaze = { view: false, face: 1 };
    const flick = (s + 0.15) % 1.25;
    o.tail =
      0.02 + 0.85 * smooth(0, 0.16, flick) * (1 - smooth(0.3, 1.15, flick));
    if (s < 0.1) {
      o.tail = 0.9 - s;
      o.crest = 0.9;
    } else if (s < 0.2) {
      o.head = -0.3;
      o.ny = -11;
      o.nx = 5;
      o.crest = 0.8;
    } else if (s < 0.44) {
      o.view = true;
      o.nx = 5;
      o.ny = -10.5;
      o.head = s < 0.32 ? 0.2 : -0.2;
      o.crest = 0.9;
    } else if (s < 1.3) {
      o.face = -1;
      o.peck = true;
    } else if (s < 2.5) {
      o.view = s > 1.45 && s < 2;
      o.nx = s > 2 ? 9 : 6;
      o.tap = s > 1.5 && s < 2.1;
      o.crest = 0.6;
      if (o.view) {
        o.head = -0.18;
        o.ny = -10.5;
      }
    } else return gaze(0.1 + ((s - 2.5) % 2.4));
    return o;
  }

  function think(dt: number): Pose {
    let pose: Pose = { ...BLANK };
    const late = ahead(),
      slow = since > 0.5;
    if (mode === "far") {
      const start = Math.max(api.bounds.left + 10, -210);
      if (since < 0.5) {
        x = mix(start, start + 16, since / 0.5);
        act -= dt;
        if (act <= 0) {
          act = 0.05;
          kick(x + some(-10, 6), some(2.4, 4.6) * (1 + since * 2.2), {
            life: 0.42,
            vx: 30,
            vy: -14,
            lift: 0.5,
          });
        }
      } else {
        laid = x - 20;
        v = 1200;
        burst(x, 6, -1, 9);
        goal = 24;
        set("enter");
      }
      return { ...POSE.run, hidden: true };
    }
    if (mode === "enter") {
      if (api.lines[0]) ground = api.lines[0].base;
      if (goal - x <= (v * v) / (2 * GRIP * 2)) {
        set("brake");
        return POSE.brake;
      }
      v = Math.min(2100, v + 15000 * dt);
      x += v * dt;
      trail(laid, x);
      return POSE.run;
    }
    if (mode === "still") {
      waited = late > 0 ? waited + dt : 0;
      if (li === 0 && !ready && api.lines[0]) {
        ready = true;
        ground = api.lines[0].base;
        edge = -1e4;
      }
      if (api.ended && late <= 0) {
        if (!api.words.length) {
          set("coil");
          leaving = true;
          return POSE.coil;
        }
        breath += dt;
        const q = Math.sin(breath * 21);
        pose = {
          ...BLANK,
          hip: 19.5,
          pitch: 0.36,
          nx: 7,
          ny: -7 + q * 1.1,
          head: 0.1,
          beak: 0.75,
          tail: -0.05,
          puff: 1.1 + q * 1.1,
          crest: 0.35,
          wing: 0.05,
        };
        if (breath > 0.44) {
          leaving = true;
          set("coil");
        }
        return pose;
      }
      const more = api.lines.length > li + 1;
      if (
        late > 0 &&
        since > (li === 0 && edge < 0 ? 0.05 : 0.13) &&
        (late > 150 || more || api.ended || waited > 0.3 || slow)
      ) {
        set(slow ? "alert" : "coil");
        facing = 1;
        front = false;
        return slow ? POSE.alert : POSE.coil;
      }
      const g = gaze(since);
      if (g.face !== facing) {
        facing = g.face;
        hop = 1;
        plant(g.face < 0 ? 3 : -3, g.face < 0 ? -4 : 4);
      }
      if (g.view !== front) {
        front = g.view;
        turn = 0.55;
      }
      const last = api.words.findLast((w) => done.has(w) && w.line === li);
      if (g.peck && last) {
        const dot = /[.!?,]["”’)]*$/.test(last.text),
          tx = last.x + last.w - (dot ? 2.5 : 4),
          ty = dot ? -1.5 : -6.5;
        const s = ((since - 0.1) % 2.4) - 0.43,
          beat = s < 0 ? 0 : (s % 0.19) / 0.19,
          n = Math.floor(s / 0.19),
          down = s > 0 && n < 4 && beat < 0.48;
        const lean = -0.34,
          hip = 20,
          rx = (x - tx) / SIZE,
          ry = -ty / SIZE;
        const cx = 9 * Math.cos(lean) - 1 * Math.sin(lean),
          cy = -hip - 9 * Math.sin(lean) - Math.cos(lean);
        const ha = 0.62,
          bx = 14 * Math.cos(ha) - 1.9 * Math.sin(ha),
          by = 14 * Math.sin(ha) + 1.9 * Math.cos(ha);
        pose = {
          ...BLANK,
          hip,
          pitch: lean,
          head: ha,
          nx: rx - bx - cx,
          ny: -ry - by - cy,
          tail: 0.5,
          crest: 0.7,
        };
        pose.snap = true;
        if (!down) {
          pose.nx -= 6;
          pose.ny -= 15;
          pose.head = 0.1;
          pose.pitch = 0.1;
          pose.hip = 21;
        }
        if (down && beat > 0.2 && pecked !== n) {
          pecked = n;
          hits.set(last, { x: 0, y: 0, a: 0, vx: -60, vy: 95, va: -1.6 });
        }
        return pose;
      }
      Object.assign(
        pose,
        { tail: g.tail },
        "head" in g && { head: g.head },
        "nx" in g && { nx: g.nx },
        "ny" in g && { ny: g.ny },
        "crest" in g && { crest: g.crest },
      );
      pose.tap = g.tap;
      return pose;
    }
    if (mode === "alert") {
      if (since > 0.1) set("coil");
      return POSE.alert;
    }
    if (mode === "coil") {
      if (since === 0) plant(-8, 4);
      if (since > 0.125) {
        launch();
        return POSE.run;
      }
      return POSE.coil;
    }
    if (mode === "run") {
      return ride(dt) ? POSE.brake : POSE.run;
    }
    if (mode === "brake") {
      slide(dt);
      return POSE.brake;
    }
    return { ...POSE.run, hidden: true };
  }

  function springs(pose: Pose, dt: number) {
    const steps = Math.ceil(dt / 0.004),
      h = dt / steps;
    for (let n = 0; n < steps; n++) {
      for (const key of PARTS) {
        const s = body[key],
          [k, d] = pose.snap ? QUICK : FEEL[key];
        s.v += (k * (pose[key] - s.at) - d * s.v) * h;
        s.at += s.v * h;
      }
      whipV +=
        (-300 * whip - 16 * whipV - body.ny.v * 0.5 - body.nx.v * 0.25) * h;
      whip += whipV * h;
    }
    whip = clamp(whip, -0.5, 0.5);
  }

  function paws(pose: Pose, dt: number) {
    if (mode === "run" || mode === "enter") {
      const fast = smooth(250, 1100, v),
        rate = Math.min(9.5, v / mix(58, 120, fast));
      phase += rate * dt;
      swipe =
        fast > 0.35
          ? [0, 0.5].map((o) =>
              [0, 0.25, 0.5, 0.75, 1].map((u) =>
                footAt(phase + o - 0.17 * u, fast),
              ),
            )
          : null;
      return [footAt(phase, fast), footAt(phase + 0.5, fast)];
    }
    if (mode === "brake") {
      const j = Math.sin(since * 90) * 0.5 * clamp(v / 500);
      return [
        { x: 5 + j, y: 0, a: -0.5 },
        { x: 10 - j, y: 0, a: -0.42 },
      ];
    }
    const want = [-2.5, 4.5];
    return feet.map((f, i) => {
      const wide = mode === "coil" ? [-9, 3][i] : want[i];
      if (Math.abs(f.x - wide) > 2.4 && !f.go && !feet.some((o) => o.go)) {
        f.go = true;
        f.n = 0;
        f.from = f.x;
        f.to = wide;
      }
      if (f.go) {
        f.n += dt / 0.1;
        const u = clamp(f.n);
        f.x = mix(f.from, f.to, smooth(0, 1, u));
        f.y = Math.sin(u * Math.PI) * 3.4;
        if (u >= 1) {
          f.go = false;
          f.y = 0;
        }
      }
      const beat = pose.tap && i === 1 ? Math.max(0, Math.sin(since * 30)) : 0;
      return { x: f.x, y: f.y, a: -beat * 0.45, toe: 0 };
    });
  }

  function shake(dt: number) {
    for (const [w, h] of hits) {
      for (let n = 0; n < 4; n++) {
        const d = dt / 4;
        h.vx += (-900 * h.x - 20 * h.vx) * d;
        h.vy += (-900 * h.y - 20 * h.vy) * d;
        h.va += (-900 * h.a - 20 * h.va) * d;
        h.x += h.vx * d;
        h.y += h.vy * d;
        h.a += h.va * d;
      }
      if (
        Math.abs(h.x) +
          Math.abs(h.y) +
          Math.abs(h.vx) * 0.03 +
          Math.abs(h.vy) * 0.03 <
        0.12
      ) {
        hits.delete(w);
        api.clear(w);
      } else api.put(w, h.x, h.y, h.a);
    }
  }

  function drift(list: Dust[], dt: number) {
    for (const d of list) {
      d.age += dt;
      const drag = Math.exp(-dt * 7);
      d.vx = (d.vx + 26) * drag - 26;
      d.vy *= drag;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    }
    return list.filter((d) => d.age < d.life);
  }

  function ghosts(c: Ctx, k: Paint) {
    c.save();
    c.globalCompositeOperation = "source-atop";
    c.textBaseline = "alphabetic";
    for (const w of api.words) {
      if (!seen.has(w) || w.line < li - 1) continue;
      const u = smooth(0.05, 0.3, api.t - seen.get(w)!);
      c.fillStyle = `rgb(${k.soot.map((q: number, i: number) => Math.round(mix(q, api.theme.rgb[i], u)))})`;
      c.font = w.font;
      if (!done.has(w)) {
        c.save();
        c.beginPath();
        c.rect(w.x - 2, w.y, Math.max(0, edge - w.x + 2), w.h);
        c.clip();
        c.fillText(w.text, w.x, w.base);
        c.restore();
      } else c.fillText(w.text, w.x, w.base);
    }
    c.restore();
  }

  function fall(dt: number, c: Ctx, k: Paint) {
    const f = feather!;
    f.t += dt;
    if (f.t < f.wait) return;
    const t = f.t - f.wait;
    if (!f.land) {
      const w = 5.2,
        s = Math.sin(t * w);
      f.x = f.x0 + s * 15 * smooth(0, 0.3, t) + t * 6;
      f.y += (9 + 40 * Math.abs(Math.cos(t * w)) ** 1.5) * dt;
      f.a = -Math.cos(t * w) * 0.5;
      if (f.y > ground - 2) {
        f.y = ground - 2;
        f.land = t;
      }
    } else {
      const q = t - f.land;
      f.a *= Math.exp(-dt * 16);
      if (q > 0.3) {
        const z = (q - 0.3) / 0.2;
        f.x += 3400 * z * dt;
        f.a = -0.25 * z;
        f.y = ground - 2 - z * 5;
        if (f.x > api.bounds.right + 20) {
          feather = null;
          return;
        }
      }
    }
    plume(c, k, f);
  }

  function depart(dt: number, c: Ctx, k: Paint) {
    const e = echo!,
      hold = [ground, v];
    ground = e.y;
    v = e.v;
    e.x += e.v * dt;
    e.phase += 9.5 * dt;
    if (e.x < api.bounds.right + 40)
      for (let i = 0; i < 4; i++)
        kick(
          e.x - 8 - (i * e.v * dt) / 4,
          some(7, 10) * (1 + 0.45 * Math.sin(e.x / 31) * Math.sin(e.x / 73)),
          {
            lift: some(0.3, 1),
            vx: some(40, 130),
            life: some(0.36, 0.5),
            age: 0.02 + i * 0.004,
          },
        );
    [ground, v] = hold;
    bird(c, k, {
      ...POSE.run,
      long: 1.25,
      tall: 0.86,
      x: e.x,
      y: e.y,
      face: 1,
      feet: [footAt(e.phase, 1), footAt(e.phase + 0.5, 1)],
      smear: [0, 0.5].map((o) =>
        [0, 0.25, 0.5, 0.75, 1].map((u) => footAt(e.phase + o - 0.17 * u, 1)),
      ),
    });
    if (e.x > api.bounds.right + 60) echo = null;
  }

  function frame(dt: number) {
    const c = api.front,
      k = api.theme.dark ? DARK : LIGHT;
    if (head && head !== api.lines[0]) relayout();
    head = api.lines[0];
    if (line()) ground = line().base;
    const was = mode;
    const pose = think(dt);
    if (was === mode) since += dt;
    if (was !== mode && mode === "run" && leaving && api.words.length)
      feather = {
        x0: x + 10,
        x,
        y: ground - 30,
        a: 0,
        t: 0,
        wait: 0.1,
        land: 0,
      };
    springs(pose, dt);
    if (line() && mode !== "far" && mode !== "enter") {
      const slack = mode === "still" ? STAND : mix(STAND, 40, clamp(v / 900));
      edge = Math.max(
        edge,
        mode === "still" && x >= goal - 1
          ? Math.min(x + bonus - STAND, line().x1)
          : x - slack + (mode === "brake" ? bonus : 0),
      );
    }
    reveal();
    shake(dt);
    face += clamp(facing - face, -dt * 19, dt * 19);
    turn = Math.min(1, turn + dt * 9);
    hop = Math.max(0, hop - dt * 8);
    nextBlink -= dt;
    if (nextBlink < 0) nextBlink = some(0.9, 2.2);
    lid =
      nextBlink < 0.09 || (mode === "still" && since > 0.3 && since < 0.37)
        ? 1
        : 0;
    dusts = drift(dusts, dt);
    fronts = drift(fronts, dt);
    dusts.push(...fronts.filter((d) => d.x < x + 6));
    fronts = fronts.filter((d) => d.x >= x + 6);
    for (const d of dusts) puff(c, k, d);
    ghosts(c, k);
    const soles = paws(pose, dt);
    if (!pose.hidden && mode !== "gone") {
      const b: BirdState = {
        ...BLANK,
        x,
        y: ground,
        face,
        hop: Math.sin(hop * Math.PI) * 3.5,
        feet: soles,
        front,
        turn,
        lid,
        whip,
        puff: pose.puff,
        smear: mode === "run" ? swipe : null,
        lag: clamp(-body.tail.v * 0.035, -0.5, 0.5),
      };
      for (const key of PARTS) b[key] = body[key].at;
      b.y -= mode === "run" ? Math.abs(Math.sin(phase * TAU)) * 1.3 : 0;
      bird(c, k, b);
    }
    if (echo) depart(dt, c, k);
    for (const d of fronts) puff(c, k, d);
    if (feather) fall(dt, c, k);
    return (
      mode === "gone" &&
      !dusts.length &&
      !fronts.length &&
      !feather &&
      !echo &&
      !hits.size
    );
  }

  return { frame };
};
