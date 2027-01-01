import {
  clamp,
  mix,
  smooth,
  type Scene,
  type SceneWord,
} from "@/registry/stream-text/scene/scene";

type Ctx = CanvasRenderingContext2D;
type Vec2 = [x: number, y: number];
type Vec3 = [x: number, y: number, z: number];
type Axes = { r: Vec3; f: Vec3 };
type Arm = { joint: Vec3; end: Vec3 };
type Ink = typeof INK & { body: string };
type Plant = { x: number; side: number };
type Step = { x: number; lift: number; roll: number; down: boolean };
type Foot = Step & { z: number; yaw: number; out: number };

const TAU = Math.PI * 2,
  { sin, cos, abs, hypot, atan2, sqrt, max, min, exp } = Math;
const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
const size = (a: Vec3) => hypot(a[0], a[1], a[2]) || 1e-6;
const unit = (a: Vec3): Vec3 => {
  const n = size(a);
  return [a[0] / n, a[1] / n, a[2] / n];
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const blend = (a: Vec3, b: Vec3, t: number): Vec3 => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
const flat = (p: Vec3): Vec2 => [p[0], p[1] + p[2] * 0.13];
const frameOf = (yaw: number): Axes => ({
  r: [cos(yaw), 0, sin(yaw)],
  f: [sin(yaw), 0, -cos(yaw)],
});
const rig = (
  o: Vec3,
  { r, f }: Axes,
  a: number,
  b: number,
  c: number,
): Vec3 => [o[0] + r[0] * a + f[0] * c, o[1] - b, o[2] + r[2] * a + f[2] * c];

function bend(a: Vec3, t: Vec3, l1: number, l2: number, pole: Vec3): Arm {
  const d: Vec3 = [t[0] - a[0], t[1] - a[1], t[2] - a[2]],
    n = min(size(d), l1 + l2 - 0.05),
    u = unit(d);
  const k = (l1 * l1 - l2 * l2 + n * n) / (2 * n),
    h = sqrt(max(0, l1 * l1 - k * k));
  const side = unit(add(pole, u, -dot(pole, u)));
  return { joint: add(add(a, u, k), side, h), end: add(a, u, n) };
}

const INK = {
  hot: "#ff6d3a",
  hot2: "#d84d1f",
  glass: "#ffd866",
  seam: "#94a2cc",
  dim: "4,5,12",
};
const STEPS = [9, 19, 32, 44, 50, 52];
const REACH: Vec2 = [14.5, 13.5];

export const flashlightScene: Scene = (api) => {
  const done = new Set<SceneWord>(),
    cooled = new Set<SceneWord>();
  const S: Record<string, { x: number; v: number }> = {};
  const to = (key: string, goal: number, w: number, z: number, dt: number) => {
    const s = (S[key] ??= { x: goal, v: 0 });
    const n = Math.ceil(dt * 250) || 1,
      h = dt / n;
    for (let i = 0; i < n; i++) {
      s.v += (w * w * (goal - s.x) - 2 * z * w * s.v) * h;
      s.x += s.v * h;
    }
    return s.x;
  };
  const to3 = (
    key: string,
    g: Vec3,
    w: number,
    z: number,
    dt: number,
  ): Vec3 => [
    to(key + 0, g[0], w, z, dt),
    to(key + 1, g[1], w, z, dt),
    to(key + 2, g[2], w, z, dt),
  ];
  const set = (key: string, x: number) => {
    S[key] = { x, v: 0 };
  };

  let mode = "run",
    clock = 0,
    line = 0,
    seen = -1,
    front = -1e4,
    swing = true,
    quiet = 0,
    act = 0;
  let lamp = 0,
    lit = 0,
    home = 0,
    k = 1,
    far: number | null = null,
    fade = 1,
    runFor = 1.5;
  const goal = { x: 0, y: 0 },
    pool = { x: 0, y: 0 },
    trail: { x: number; y: number; l: number; t: number }[] = [],
    shownAt = new Map<SceneWord, number>();
  let trailAt = 0,
    jolt = 0,
    marks: { t: number; big?: number }[] = [],
    rush = 0,
    halt = 0;
  let lensDir: Vec3 = [0, 0, -1],
    plants: Plant[] = [],
    gone = 0,
    pace = 0;

  const layout = () => {
    const { bounds } = api;
    k = bounds.width < 500 ? 0.88 : 1;
    home = clamp(bounds.width * 0.3, 70, 260);
    return bounds.bottom - 20;
  };
  const ground = (fy: number): Vec2 => [(pool.x - home) / k, (pool.y - fy) / k];

  function plan(distance: number) {
    plants = [];
    let x = 8,
      i = 0;
    plants.unshift({ x: 8, side: 1 });
    x = -8;
    plants.unshift({ x, side: -1 });
    let side = 1;
    while (x > -distance - 90) {
      x -= STEPS[min(i++, STEPS.length - 1)];
      plants.unshift({ x, side });
      side = -side;
    }
  }
  function planWalk(distance: number) {
    const stride = 20 + pace * 0.125;
    plants = [
      { x: -8, side: 1 },
      { x: 8, side: -1 },
    ];
    for (let x = 8, side = 1; x < distance + 90; side = -side) {
      x += stride;
      plants.push({ x, side });
    }
  }
  function foot(side: number, root: number): Step {
    const own = plants.filter((p) => p.side === side);
    for (let i = 0; i < own.length; i++) {
      const p = own[i],
        next = own[i + 1];
      if (!next) return { x: p.x, lift: 0, roll: 0, down: true };
      const gap = next.x - p.x,
        c = min(21, gap * 0.26),
        off = p.x + c,
        on = next.x - c;
      if (root < off)
        return {
          x: p.x,
          lift: 0,
          roll: smooth(off - 12, off, root) * 0.5 * clamp(gap / 80),
          down: true,
        };
      if (root < on) {
        const u = (root - off) / (on - off),
          big = clamp(gap / 100);
        return {
          x: mix(p.x, next.x, u * u * (3 - 2 * u) * 0.5 + u * 0.5),
          lift:
            big * 17 * sin(Math.PI * Math.pow(u, 0.72)) + 2 * sin(Math.PI * u),
          roll:
            big * mix(1.25, -0.35, smooth(0.1, 0.95, u)) + (1 - u) * 0.3 * big,
          down: false,
        };
      }
    }
    return { x: side * 8, lift: 0, roll: 0, down: true };
  }

  const strokes = (c: Ctx, pts: Vec2[], width: number, color: string) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
    c.stroke();
  };
  const disc = (
    c: Ctx,
    p: Vec2,
    r: number,
    color: string,
    ry = r,
    turn = 0,
  ) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(p[0], p[1], r, ry, turn, 0, TAU);
    c.fill();
  };

  const ribbon = (
    c: Ctx,
    pts: Vec2[],
    widths: (t: number) => number,
    grow = 0,
  ) => {
    const L: Vec2[] = [],
      R: Vec2[] = [];
    pts.forEach((p, i) => {
      const a = pts[max(0, i - 1)],
        b = pts[min(pts.length - 1, i + 1)],
        n = hypot(b[0] - a[0], b[1] - a[1]) || 1,
        w = widths(i / (pts.length - 1)) / 2 + grow;
      L.push([p[0] - ((b[1] - a[1]) / n) * w, p[1] + ((b[0] - a[0]) / n) * w]);
      R.push([p[0] + ((b[1] - a[1]) / n) * w, p[1] - ((b[0] - a[0]) / n) * w]);
    });
    c.beginPath();
    [...L, ...R.reverse()].forEach((p, i) =>
      i ? c.lineTo(...p) : c.moveTo(...p),
    );
    c.closePath();
    c.fill();
    for (const i of [0, pts.length - 1]) {
      c.beginPath();
      c.arc(...pts[i], widths(i ? 1 : 0) / 2 + grow, 0, TAU);
      c.fill();
    }
  };
  const limb = (a: Vec2, j: Vec2, e: Vec2, n = 18): Vec2[] => {
    const m = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2],
      q = [j[0] + (j[0] - m[0]) * 0.95, j[1] + (j[1] - m[1]) * 0.95];
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n,
        u = 1 - t;
      return [
        u * u * a[0] + 2 * u * t * q[0] + t * t * e[0],
        u * u * a[1] + 2 * u * t * q[1] + t * t * e[1],
      ];
    });
  };
  const carve = (c: Ctx, draw: () => void) => {
    c.save();
    c.globalCompositeOperation = "destination-out";
    draw();
    c.restore();
  };

  function drawLeg(c: Ctx, hip: Vec3, f: Foot, yaw: number) {
    const way = frameOf(yaw),
      ahead = way.f[0] < -0.5 ? -1 : 1,
      ankle: Vec3 = [f.x, -2.6 - f.lift - max(0, sin(f.roll)) * 7.5, f.z];
    const { joint } = bend(
      hip,
      ankle,
      20.5,
      19.6,
      add(way.f, [f.out * (f.out * ahead > 0 ? 0.62 : 0.16), -0.2, 0]),
    );
    const e = flat(ankle);
    ribbon(
      c,
      limb(flat(hip), flat(joint), e),
      (t: number) => 1.9 + 1.3 * sin(Math.PI * Math.pow(t, 0.8)),
    );
    const s = way.f[0],
      toe = mix(f.out * 9.5, s * 12, smooth(0.25, 0.7, abs(s))),
      d = Math.sign(toe);
    c.save();
    c.translate(...e);
    c.rotate(f.roll * (s >= 0 ? 1 : -1));
    c.beginPath();
    c.moveTo(-d * 2.4, 0.4);
    c.quadraticCurveTo(d * 1.5, -2.6, toe * 0.7, 0.1);
    c.quadraticCurveTo(toe * 1.05, 1.2, toe, 2.4);
    c.quadraticCurveTo(toe * 0.4, 3, -d * 1.6, 2.6);
    c.quadraticCurveTo(-d * 3.4, 2, -d * 2.4, 0.4);
    c.fill();
    c.restore();
  }

  function drawArm(
    c: Ctx,
    shoulder: Vec3,
    elbow: Vec3,
    hand: Vec3,
    near: boolean,
  ) {
    const pts = limb(flat(shoulder), flat(elbow), flat(hand)),
      w = (t: number) => 1.9 + 1 * sin(Math.PI * t);
    if (near) carve(c, () => ribbon(c, pts.slice(5), w, 1.3));
    ribbon(c, pts, w);
    disc(c, pts.at(-1)!, 2.7, c.fillStyle as string, 2.4);
  }

  function drawTorch(c: Ctx, ink: Ink, hand: Vec3, dir: Vec3, on: number) {
    const at = (d: number) => flat(add(hand, dir, d)),
      ang = atan2(at(1)[1] - at(0)[1], at(1)[0] - at(0)[0]),
      face = abs(dir[2]);
    c.lineCap = "butt";
    const tube = (d0: number, d1: number, w: number, col: string) => {
      disc(c, at(d0), (w / 2) * face + 0.3, col, w / 2, ang);
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(...at(d0));
      c.lineTo(...at(d1));
      c.stroke();
      disc(c, at(d1), (w / 2) * face + 0.3, col, w / 2, ang);
    };
    tube(-4.5, 6.5, 4.4, ink.hot);
    const p = at(6),
      q = at(10.5),
      nx = -sin(ang),
      ny = cos(ang);
    c.fillStyle = ink.hot2;
    c.beginPath();
    c.moveTo(p[0] + nx * 2.2, p[1] + ny * 2.2);
    c.lineTo(q[0] + nx * 4, q[1] + ny * 4);
    c.lineTo(q[0] - nx * 4, q[1] - ny * 4);
    c.lineTo(p[0] - nx * 2.2, p[1] - ny * 2.2);
    c.fill();
    disc(c, q, 4 * face + 0.8, ink.hot2, 4, ang);
    if (dir[2] > -0.35)
      disc(
        c,
        at(10.8),
        3.1 * face + 0.7,
        on > 0.3 ? ink.glass : ink.seam,
        3.1,
        ang,
      );
    else
      strokes(
        c,
        [
          [q[0] + nx * 3.4, q[1] + ny * 3.4],
          [q[0] - nx * 3.4, q[1] - ny * 3.4],
        ],
        1.3,
        on > 0.3 ? ink.glass : ink.seam,
      );
    disc(c, flat(add(hand, dir, -0.5)), 2.8, ink.body);
  }

  function drawHead(c: Ctx, o: Vec3, yaw: number, pitch: number, tilt: number) {
    const X = sin(yaw) * cos(pitch),
      up = -sin(pitch),
      near = -cos(yaw) * cos(pitch);
    c.save();
    c.translate(...flat(o));
    c.rotate(tilt - sin(yaw) * pitch * 0.6 + sin(yaw) * 0.16);
    c.scale(1.12, 1.06);
    c.beginPath();
    c.moveTo(0, -9.2);
    c.bezierCurveTo(5.2, -9.4, 7.2, -4.6, 6.5, 0.2);
    c.bezierCurveTo(5.8, 5, 3.4, 8.4, 0, 8.4);
    c.bezierCurveTo(-3.4, 8.4, -5.8, 5, -6.5, 0.2);
    c.bezierCurveTo(-7.2, -4.6, -5.2, -9.4, 0, -9.2);
    c.fill();
    const out = smooth(0.35, 0.9, abs(X)) * 5;
    if (near < 0.75 && out > 0.3)
      ribbon(
        c,
        [
          [X * 4, up * 3],
          [Math.sign(X) * (5.6 + out), up * 4 + 0.8],
        ],
        (t: number) => 2.4 - t * 0.9,
      );
    c.restore();
  }

  function drawBody(c: Ctx, hip: Vec3, chest: Vec3, belly: number) {
    const a = [chest[0], chest[1] - 1],
      b = [hip[0], hip[1] + 5],
      m = [(a[0] + b[0]) / 2 + belly, (a[1] + b[1]) / 2];
    const pts = Array.from({ length: 25 }, (_, i): Vec2 => {
      const t = i / 24,
        u = 1 - t,
        q = [m[0] * 2 - (a[0] + b[0]) / 2, m[1] * 2 - (a[1] + b[1]) / 2];
      return [
        u * u * a[0] + 2 * u * t * q[0] + t * t * b[0],
        u * u * a[1] + 2 * u * t * q[1] + t * t * b[1],
      ];
    });
    ribbon(
      c,
      pts,
      (t: number) => 13.6 * sqrt(max(0, 1 - (2 * Math.pow(t, 0.92) - 1) ** 2)),
    );
  }

  function sweep(dt: number) {
    const { lines } = api,
      rx = poolSize()[0];
    while (
      lines[line] &&
      lines[line].full &&
      front >= lines[line].x1 &&
      lines[line + 1]
    ) {
      line++;
      front = -1e4;
      swing = true;
    }
    if (line >= lines.length) line = max(0, lines.length - 1);
    const l = lines[line];
    if (!l) {
      goal.x = home + 60;
      goal.y = 16;
      return;
    }
    const first = l.x0 + rx * 0.2;
    if (swing) {
      goal.x = first;
      goal.y = l.y + l.h / 2;
      if (
        abs(pool.x - first) < 26 + rush * 20 &&
        abs(pool.y - goal.y) < 9 + rush * 3
      ) {
        swing = false;
        front = min(front, l.x0);
      }
    } else {
      const end = max(first, l.x1 - rx * 0.3),
        gap = end - goal.x;
      goal.x += clamp(
        gap * mix(9, 22, rush) * dt,
        0,
        (700 + 900 * rush + max(0, gap) * 4) * dt,
      );
      goal.y = l.y + l.h / 2;
    }
  }
  const poolSize = (): Vec2 => {
    const d = clamp((api.bounds.bottom - 20 - pool.y) / 400);
    const q = min(1, api.bounds.width / 420);
    return [mix(54, 66, d) * q, mix(28, 34, d)];
  };

  function reveal(dt: number) {
    const { lines, words, theme } = api,
      rx = poolSize()[0],
      l = lines[line];
    if (l && !swing && lit > 0.4 && abs(pool.y - l.y - l.h / 2) < 13)
      front = max(
        front,
        min(
          pool.x + rx * 0.5,
          max(front, l.x0 - rx * 0.4) + (3200 + 2500 * rush) * dt,
        ),
      );
    for (const w of words) {
      if (w.line < line) {
        if (!done.has(w)) {
          done.add(w);
          if (!shownAt.has(w)) shownAt.set(w, api.t);
          api.clear(w);
        }
      } else if (w.line === line && !done.has(w)) {
        const a = front - w.x,
          b = a + rx * 0.45;
        if (b <= 0) continue;
        if (!shownAt.has(w)) shownAt.set(w, api.t);
        api.show(w);
        if (a >= w.w) {
          done.add(w);
          w.ink.style.maskImage = w.ink.style.webkitMaskImage = "";
        } else
          w.ink.style.maskImage =
            w.ink.style.webkitMaskImage = `linear-gradient(90deg,#000 ${a}px,transparent ${b}px)`;
      }
      const t0 = shownAt.get(w);
      if (t0 !== undefined && !cooled.has(w)) {
        const u = smooth(0.25, 1.1, api.t - t0);
        if (u >= 1) {
          cooled.add(w);
          w.ink.style.color = "";
        } else
          w.ink.style.color = `color-mix(in srgb, #fff ${100 - u * 100}%, ${theme.fg})`;
      }
    }
  }
  const allSeen = () => {
    const l = api.lines.at(-1);
    return !l || (line === api.lines.length - 1 && front >= l.x1);
  };

  return {
    frame(dt) {
      const { front: c, back, bounds, theme, words } = api,
        ink = { ...INK, body: theme.fg },
        t = api.t;
      const waiting = words.find((w) => !w.visible),
        late = waiting ? t - waiting.born : 0;
      rush +=
        (smooth(0.3, 1, late) * (mode === "work" || mode === "stall" ? 1 : 0) -
          rush) *
        min(1, dt * 9);
      clock +=
        dt * (api.ended && (mode === "run" || mode === "click") ? 1.9 : 1);
      const fy = layout();
      if (far === null) {
        const edge = (bounds.left - home) / k - 16;
        far = max(-560, edge);
        fade = far > edge + 1 ? 0 : 1;
        plan(-far);
        runFor = clamp(-far / 330, 0.8, 1.5);
        pool.x = home + 150;
        pool.y = fy - 170;
      }
      fade = min(1, fade + dt * 5);

      if (words.length !== seen) {
        seen = words.length;
        quiet = 0;
      } else quiet += dt;
      let root = halt,
        speed = 0,
        yawT,
        headT,
        pitchT,
        leanT = 0,
        aim = 0,
        on = 1;
      let hand: Vec3 | null = null,
        dir: Vec3 = [0, -0.2, -1],
        left: Vec3 | null = null,
        leftW = 20,
        handW = 22,
        shrug = 0;
      const before = clock - dt,
        hit = (at: number) => before < at && clock >= at;

      if (mode === "run") {
        const u = clamp(clock / runFor),
          e = 1 - Math.pow(1 - u, 1.45);
        root = far * (1 - e);
        speed =
          (-far / runFor) * 1.45 * Math.pow(1 - u, 0.45) * (u < 1 ? 1 : 0);
        if (u > 0.86) {
          yawT = 0.5;
          headT = 0.35;
          pitchT = 0.5;
        } else {
          yawT = Math.PI / 2;
          headT = Math.PI / 2;
          pitchT = 0.1;
        }
        if (u >= 1) {
          mode = "click";
          clock = 0;
        }
        if (api.ended && !words.length) {
          mode = "off";
          clock = 0.3;
          halt = root;
          plan(0);
          plants.forEach((p) => (p.x += root));
        }
      }
      if (mode === "click") {
        yawT = 0.3;
        headT = 0.45;
        pitchT = 0.5;
        aim = 1;
        goal.x = home + 135;
        goal.y = fy - 285;
        if (hit(0.1)) {
          marks.push({ t: 0 });
          jolt = 1;
        }
        if (clock > 0.15 && clock < 0.36) {
          aim = 0;
          hand = [3, -1, 15];
          dir = [0.35, -0.6, 0.55];
          handW = 30;
          yawT = 0.75;
          headT = 1.15;
          pitchT = -0.3;
        }
        if (hit(0.46)) {
          marks.push({ t: 0 });
          jolt = 1;
          lamp = 1;
        }
        if (clock > 0.5) {
          mode = "work";
          clock = 0;
          lamp = 1;
        }
      }
      if (mode === "work") {
        sweep(dt);
        lamp = 1;
        aim = 1;
        if (api.ended && allSeen()) {
          mode = "off";
          clock = 0;
        } else if (quiet > 0.3 && allSeen() && words.length) {
          mode = "stall";
          clock = 0;
          act = quiet > 2 ? 1 : 0;
        }
      }
      if (mode === "stall") {
        aim = 1;
        const called = !allSeen() || api.ended;
        if (called) clock += dt * 0.8;
        if (act === 0) {
          const T = clock,
            beats = [
              [0, 1],
              [0.05, 0.25],
              [0.1, 0.9],
              [0.16, 0.15],
              [0.2, 0.7],
              [0.26, 0],
            ];
          if (T < 0.74) on = beats.filter((b) => b[0] <= T).at(-1)![1];
          if (T > 0.16 && T < 0.86) {
            aim = 0;
            yawT = 1.15;
            headT = 1.2;
            pitchT = -0.35;
            leanT = 1.5;
            hand = [3, -13, 18];
            dir = [0.72, -0.7, -0.1];
            handW = 26;
            const lift = (T > 0.3 && T < 0.43) || (T > 0.52 && T < 0.66);
            left = lift ? [5, 10, 20] : [9, -2.5, 24];
            leftW = lift ? 24 : 46;
          }
          if (hit(0.48)) {
            jolt = 1.4;
            marks.push({ t: 0, big: 1 });
          }
          if (hit(0.72)) {
            jolt = 2;
            marks.push({ t: 0, big: 1 });
          }
          if (T > 0.74) on = T < 0.78 ? 0.9 : T < 0.82 ? 0.3 : 1;
          if (T > 0.26 && T < 0.8) {
            pool.x = home + 150;
            pool.y = fy - 150;
            if (S.px) set("px", pool.x);
            if (S.py) set("py", pool.y);
            trail.length = 0;
          }
          if (T > 0.8) sweep(dt);
          if (T > 1.02) {
            mode = "work";
            clock = 0;
            if (!called) {
              mode = "stall";
              act = 1;
            }
          }
        } else {
          sweep(dt);
          const T = clock;
          if (T > 0.9 && T < 2) {
            headT = 2.5;
            pitchT = 0;
            yawT = 0.7;
            shrug = smooth(1.2, 1.4, T) - smooth(1.6, 1.85, T);
          }
          if (called) {
            mode = "work";
            clock = 0;
          } else if (T > 4) {
            act = 0;
            clock = 0;
          }
        }
      }
      if (mode === "off") {
        on = clock < 0.24 ? 1 : 0;
        aim = clock < 0.08 ? 1 : 0;
        hand = [3, -7, 16];
        dir = [0.5, -0.55, 0.5];
        yawT = 0.2;
        headT = 0.5;
        pitchT = -0.3;
        if (hit(0.24)) {
          marks.push({ t: 0 });
          jolt = 1;
        }
        if (clock > 0.42) {
          const distance = halt + (home - bounds.left) / k + 30;
          pace = clamp(distance / 2.8, 150, 230);
          planWalk(distance);
          mode = "walk";
          clock = 0;
        }
      }
      if (mode === "walk") {
        on = 0;
        gone += pace * smooth(0, 0.4, clock) * dt;
        root = halt - gone;
        yawT = headT = -Math.PI / 2;
        pitchT = 0.05;
      }

      const tremor = [
        sin(t * 41) * 0.35 + sin(t * 27.3 + 1) * 0.5 + sin(t * 5.1) * 1.6,
        sin(t * 37 + 2) * 0.35 + sin(t * 23.7) * 0.45 + sin(t * 4.3 + 1) * 1.1,
      ];
      if (mode !== "run") {
        const w = (swing ? 13 : 15) + rush * 14;
        pool.x = to("px", goal.x + tremor[0], w, 0.78, dt);
        pool.y = to(
          "py",
          goal.y + tremor[1] + min(26, abs(goal.x - pool.x) * 0.07) + jolt * 3,
          w,
          0.85,
          dt,
        );
      } else {
        set("px", pool.x);
        set("py", pool.y);
      }
      reveal(dt);
      lit += ((lamp ? on : 0) - lit) * min(1, dt * 45);
      jolt *= exp(-dt * 16);

      const [lx, ly] = ground(fy),
        gx = (goal.x - home) / k;
      yawT ??= atan2(lx, 150) * 0.72;
      headT ??= atan2(mix(lx, gx, 0.6), 130);
      pitchT ??= atan2(-ly - 74, hypot(lx, 150)) * 0.75;
      const yaw = to("yaw", yawT, 10, 0.82, dt),
        head = to("head", headT, 17, 0.85, dt),
        pitch = to("pitch", pitchT, 14, 0.9, dt);
      const lean = to(
        "lean",
        leanT +
          (mode === "walk"
            ? -2
            : mode === "run"
              ? clamp(speed / 430) * 7 - smooth(0.8, 0.95, clock / runFor) * 4
              : clamp(lx / 420, -1, 1) * 4.6),
        10,
        0.6,
        dt,
      );
      const moving = mode === "run" || mode === "walk",
        along = mode === "walk" ? gone : root;
      const sway = to(
        "sway",
        moving ? 0 : clamp(lx / 420, -1, 1) * -1.6 - 1.6,
        7,
        0.7,
        dt,
      );
      const idle = moving ? 0 : sin(t * 2.3) * 0.35;

      const feet = [-1, 1].map((side) => {
        const f: Foot = { ...foot(side, along), z: 0, yaw: 0, out: 0 },
          pivot = to(
            "foot" + side,
            mode === "run" && root < -14
              ? Math.PI / 2
              : mode === "walk"
                ? -Math.PI / 2
                : side * 0.42,
            side > 0 ? 17 : 13,
            1,
            dt,
          );
        if (mode === "walk") {
          f.x = halt - f.x;
          f.lift *= 0.5;
          f.roll *= 0.75;
        }
        f.lift += min(4.5, abs(S["foot" + side].v) * 0.34) * (f.down ? 1 : 0);
        f.z = side * 4 * sin(mode === "run" ? yaw : pivot);
        f.yaw = pivot;
        f.out = Math.sign(f.x - root) || side;
        return f;
      });
      const run =
        mode === "run" ? clamp(speed / 300) : mode === "walk" ? 0.5 : 0;
      const phase = (() => {
        const i = plants.findIndex((p) => p.x > along);
        if (i < 1) return 0;
        return (along - plants[i - 1].x) / (plants[i].x - plants[i - 1].x);
      })();
      const bob = run * (2.6 * -sin(Math.PI * phase) + 1.6),
        sink = to(
          "sink",
          (moving ? 0 : 2.6) + jolt * 0.9 + bob,
          moving ? 60 : 24,
          0.8,
          dt,
        );
      const body = frameOf(yaw);
      const hip: Vec3 = [root + sway, -41 + sink, 0],
        chest: Vec3 = [root + sway * 0.4 + lean, -65 + sink * 1.15 + idle, 0];
      const hemX = to("hem", hip[0], 15, 0.38, dt),
        hem = [clamp(hemX, hip[0] - 7, hip[0] + 7), 0, 0];

      const rs = rig(chest, body, 5, -3.6 + shrug * 2.5, 0),
        ls = rig(chest, body, -5, -3.6 + shrug * 2.5, 0);
      const gait = (side: number) => {
        const f = feet[side > 0 ? 0 : 1];
        return clamp((f.x - root) / 26, -1.2, 1.2);
      };
      let rHandG: Vec3, lHandG: Vec3;
      if (mode === "run") {
        const a = gait(1),
          b = gait(-1);
        rHandG = [1.5 - a * 1, -13 + max(0, a) * 9, 5 + a * 15];
        lHandG = [-1.5, -13 + max(0, b) * 9, 5 + b * 15];
        handW = leftW = 40;
        dir = unit([0.9, -0.35 - a * 0.5, -0.1]);
      } else if (mode === "walk") {
        const a = -gait(1),
          b = -gait(-1);
        rHandG = [1.5, -22 + max(0, a) * 2, 1 + a * 9];
        lHandG = [-1.5, -22 + max(0, b) * 2, 1 + b * 9];
        dir = unit([-0.6, 0.75, 0.1]);
      } else {
        rHandG = hand ?? [2, -6, 15];
        lHandG = left ?? [1.5, -18, 2];
      }
      const A = to("aim", aim, aim ? 20 : 24, 1, dt),
        rl = to3("rh", rHandG, handW, 0.85, dt),
        ll = to3("lh", lHandG, leftW, 0.85, dt),
        rest = unit(to3("dir", dir, 20, 0.9, dt));
      const spot = [lx, ly, -95],
        aimDir = unit([spot[0] - rs[0], spot[1] - rs[1], spot[2] - rs[2]]);
      const aimHand = add(rs, aimDir, 25.5),
        restHand = rig(rs, body, ...rl);
      const rhT = blend(restHand, add(aimHand, [0, jolt * 1.5, 0]), A);
      const poleR = unit(add(add([0, 1, 0], body.r, 0.7), body.f, -0.5)),
        poleL = unit(add(add([0, 0.5, 0], body.r, -1.1), body.f, -0.7));
      const ra = bend(rs, rhT, ...REACH, poleR),
        la = bend(ls, rig(ls, body, ...ll), ...REACH, poleL);
      lensDir = unit(
        blend(rest, unit([lx - ra.end[0], ly - ra.end[1], -95 - ra.end[2]]), A),
      );

      const front3 = (arm: Arm) => (arm.joint[2] + arm.end[2]) / 2 > 1.5,
        aimed = A > 0.3;
      const [rx, ry] = poolSize(),
        spin = clamp(lx / 500, -1, 1) * 0.16;
      const lensAt = flat(add(ra.end, lensDir, 11)),
        LX = home + lensAt[0] * k,
        LY = fy + lensAt[1] * k;

      trailAt += dt;
      while (trailAt > 1 / 60) {
        trailAt -= 1 / 60;
        trail.push({ x: pool.x, y: pool.y, l: lit, t: 0 });
        if (trail.length > 46) trail.shift();
      }

      const H = bounds.bottom - bounds.top,
        W = bounds.right - bounds.left;
      const skirt = fy - 7 * k;
      if (skirt < bounds.bottom) {
        const shade = back.createLinearGradient(0, skirt, 0, bounds.bottom);
        shade.addColorStop(0, "rgba(150,165,215,0.1)");
        shade.addColorStop(1, "rgba(150,165,215,0)");
        back.fillStyle = shade;
        back.fillRect(bounds.left, skirt, W, bounds.bottom - skirt);
      }

      const spotFill = (
        pen: Ctx,
        x: number,
        y: number,
        sx: number,
        sy: number,
        turn: number,
        alpha: number,
        rgb: string,
      ) => {
        pen.save();
        pen.translate(x, y);
        pen.rotate(turn);
        pen.scale(sx, sy);
        const g = pen.createRadialGradient(0, 0, 0, 0, 0, 1);
        for (const [o, a] of [
          [0, 1],
          [0.8, 1],
          [0.86, 0.5],
          [0.95, 0.42],
          [1, 0],
        ])
          g.addColorStop(o, `rgba(${rgb},${a * alpha})`);
        pen.fillStyle = g;
        pen.beginPath();
        pen.arc(0, 0, 1, 0, TAU);
        pen.fill();
        pen.restore();
      };
      trail.forEach((p, i) => {
        const q = (i + 1) / trail.length;
        spotFill(
          back,
          p.x,
          p.y,
          rx * 0.95,
          ry * 0.8,
          0,
          p.l * 0.011 * q * q,
          "255,228,176",
        );
      });
      if (lit > 0.01) {
        const ang = atan2(pool.y - LY, pool.x - LX),
          nx = -sin(ang),
          ny = cos(ang);
        const beam = (pen: Ctx, grow: number, alpha: number, rgb: string) => {
          const wide = hypot(rx * grow * nx, ry * grow * ny);
          pen.fillStyle = `rgba(${rgb},${alpha * lit})`;
          pen.beginPath();
          pen.moveTo(LX + nx * 2.6 * k, LY + ny * 2.6 * k);
          pen.lineTo(pool.x + nx * wide, pool.y + ny * wide);
          pen.lineTo(pool.x - nx * wide, pool.y - ny * wide);
          pen.lineTo(LX - nx * 2.6 * k, LY - ny * 2.6 * k);
          pen.fill();
        };
        const pen = back,
          rgb = "255,240,206";
        const hole = new Path2D();
        hole.rect(bounds.left, bounds.top, W, H);
        hole.ellipse(pool.x, pool.y, rx * 1.05, ry * 1.05, spin, 0, TAU);
        pen.save();
        pen.clip(hole, "evenodd");
        beam(pen, 1, 0.08, rgb);
        beam(pen, 0.62, 0.07, rgb);
        pen.restore();
        spotFill(
          back,
          pool.x,
          pool.y,
          rx * 1.12,
          ry * 1.12,
          spin,
          lit * 0.36,
          "255,228,176",
        );
      }

      c.save();
      c.globalAlpha = fade;
      c.translate(home, fy);
      c.scale(k, k);
      const cast = clamp(lx / 420, -1, 1) * lit;
      c.save();
      c.translate(root, -1);
      c.transform(1, 0, -cast * 2.1, 1, 0, 0);
      c.fillStyle = `rgba(${ink.dim},0.6)`;
      c.beginPath();
      c.ellipse(0, 4 + lit * 3, 13.5, 4 + lit * 4, 0, 0, TAU);
      c.fill();
      c.restore();

      c.fillStyle = ink.body;
      feet.forEach((f, i) =>
        drawLeg(
          c,
          rig(hip, body, (i ? 1 : -1) * 3, -1, 0),
          f,
          mode === "run" ? yaw : f.yaw,
        ),
      );
      const rFront = aimed ? sin(yaw) > 0.62 : front3(ra),
        lFront = front3(la);
      const torch = () => {
        drawTorch(c, ink, ra.end, lensDir, lit);
        c.fillStyle = ink.body;
      };
      const right = () => {
        if (lensDir[2] < 0) torch();
        drawArm(c, rs, ra.joint, ra.end, rFront);
        if (lensDir[2] >= 0) torch();
      };
      if (!lFront) drawArm(c, ls, la.joint, la.end, false);
      if (!rFront) right();
      drawBody(
        c,
        hip,
        chest,
        mode === "walk" ? -0.8 : (hem[0] - hip[0]) * 0.45 - lean * 0.25,
      );
      drawHead(
        c,
        [
          chest[0] + lean * 0.3 + body.f[0] * 1.4,
          chest[1] - 12.4 + (moving ? 0 : pitch * 0.4),
          0,
        ],
        head,
        pitch,
        clamp(lean * 0.02 + shrug * 0.16 - S.head.v * 0.012, -0.3, 0.3),
      );
      if (lFront) drawArm(c, ls, la.joint, la.end, true);
      if (rFront) right();

      marks = marks.filter((m) => (m.t += dt) < 0.2);
      for (const m of marks) {
        const u = m.t / 0.2,
          o = flat(add(ra.end, lensDir, m.big ? 9 : 11)),
          q = flat(add(ra.end, lensDir, 14)),
          mid = m.big ? -0.75 : atan2(q[1] - o[1], q[0] - o[0]),
          near = m.big ? 7 : 6;
        for (const d of [-0.85, 0, 0.85]) {
          const a = mid + d,
            n = near + u * 5,
            f = n + 4.5 * (1 - u * 0.7);
          strokes(
            c,
            [
              [o[0] + cos(a) * n, o[1] + sin(a) * n],
              [o[0] + cos(a) * f, o[1] + sin(a) * f],
            ],
            1.3 * (1 - u * 0.6),
            ink.body,
          );
        }
      }
      c.restore();

      if (mode === "walk" && home + root * k < bounds.left - 30) {
        for (const w of words) {
          w.ink.style.maskImage = w.ink.style.webkitMaskImage = "";
          api.clear(w);
        }
        return true;
      }
      return false;
    },
  };
};
