import {
  clamp,
  mix,
  smooth,
  type Scene,
  type SceneWord,
} from "@/registry/stream-text/scene/scene";

type Ctx = CanvasRenderingContext2D;
type Point = [x: number, y: number];
type Paint = typeof PAINT.light;
type Foot = { x: number; y: number; roll: number };
type Dog = {
  hip: Point;
  sho: Point;
  feet: Foot[];
  kick: boolean;
  dirty: number;
  arch: number;
  look: number;
  lean: number;
  tilt: number;
  ears: number;
  flop: number;
  blink: number;
  wind: number;
  tail: number;
  beat: number;
  wave: number;
};
type Glyph = {
  ch: string;
  w: number;
  x: number;
  t: number;
  sx: number;
  turn: number;
  T: number;
  up: number;
};
type Clod = {
  line: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  t: number;
  a: number;
  land?: boolean;
  turn: number;
  deep: boolean;
};
type Pile = {
  line: number;
  x: number;
  h: number;
  side: number;
  hit: boolean;
  hV?: number;
  shiver?: number;
};
type TrailPuff = {
  line: number;
  x: number;
  r: number;
  life: number;
  t: number;
};
const TAU = Math.PI * 2,
  S = 0.92;
const LEAD = 20,
  NOSE = 48;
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
    ink: "#051b23",
    dirt: "#a67c58",
    deep: "#85603f",
  },
  dark: {
    ink: "#ececec",
    dirt: "#8c6a4d",
    deep: "#6b4e37",
  },
};

/** The logo is drawn in its own 1200 x 760 space. Its ground line is y = 759. */
const LOGO = 0.0605,
  UNIT = LOGO / S,
  MIDDLE = 400,
  FLOOR = 759;
const HIND = (143.5 - MIDDLE) * UNIT,
  FORE = (634 - MIDDLE) * UNIT;

function drawDog(c: Ctx, d: Dog, P: Paint, bg: string) {
  const dropHip = (d.hip[1] + 22.6) / UNIT - d.wind * 105,
    dropSho = (d.sho[1] + 21.6) / UNIT - d.wind * 75,
    slim = 1 - d.wind * 0.3,
    pinch = d.arch * 5;
  const bend = (x: number, y: number): Point => {
    const u = clamp((x - 330) / 440);
    return [
      x + mix(pinch, -pinch, u) + d.lean * ((FLOOR - y) / 500),
      y + mix(dropHip, dropSho, u * u * (3 - 2 * u)),
    ];
  };
  const to = (p: Path2D, x: number, y: number) => p.lineTo(...bend(x, y));
  const curve = (
    p: Path2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x: number,
    y: number,
  ) => p.bezierCurveTo(...bend(x1, y1), ...bend(x2, y2), ...bend(x, y));

  const wag = d.wave * Math.sin(d.beat) * 34,
    root = bend(407, 441),
    tip = bend(3, 335),
    rise = bend(470, 335),
    tipAt: Point = [tip[0] + Math.abs(d.tail) * 0.35, tip[1] + d.tail + wag];
  const torso = new Path2D();
  torso.moveTo(...tipAt);
  torso.quadraticCurveTo(
    mix(tipAt[0], rise[0], 0.55),
    mix(tipAt[1], rise[1], 0.55) - wag * 0.35 + (rise[1] - tipAt[1]) * 0.3,
    ...rise,
  );
  curve(torso, 585, 335, 680, 303, 763, 245);
  to(torso, 828, 485);
  to(torso, 640, 623);
  curve(torso, 597, 614, 555, 609, 512, 609);
  to(torso, 284, 443);
  torso.lineTo(...root);
  torso.quadraticCurveTo(
    mix(root[0], tipAt[0], 0.5),
    mix(root[1], tipAt[1], 0.5) + wag * 0.25 - (tipAt[1] - tip[1]) * 0.2,
    ...tipAt,
  );
  torso.closePath();

  const footAt = (f: Foot, half: number): [Point, Point] => {
    const cx = MIDDLE + f.x / UNIT,
      cy = FLOOR + f.y / UNIT,
      cs = Math.cos(f.roll * 0.55) * half,
      sn = Math.sin(f.roll * 0.55) * half;
    return [
      [cx - cs, Math.min(FLOOR, cy - sn * 1.4)],
      [cx + cs, Math.min(FLOOR, cy + sn * 0.3)],
    ];
  };
  const hind = (f: Foot) => {
    const p = new Path2D(),
      [heel, toe] = footAt(f, 71.5 * slim),
      shift = toe[0] - 215,
      lift = toe[1] - FLOOR;
    p.moveTo(...bend(284, 443));
    p.lineTo(...heel);
    p.lineTo(...toe);
    const a = bend(285, 663),
      b = bend(390, 609);
    p.bezierCurveTo(
      a[0] + shift * 0.7,
      Math.min(a[1] + lift * 0.7, FLOOR),
      b[0] + shift * 0.25,
      b[1] + lift * 0.2,
      ...bend(512, 609),
    );
    p.lineTo(...bend(540, 430));
    p.closePath();
    return p;
  };
  const fore = (f: Foot) => {
    const p = new Path2D(),
      [heel, toe] = footAt(f, 49 * slim);
    p.moveTo(...bend(828, 485));
    p.lineTo(...toe);
    p.lineTo(...heel);
    p.lineTo(...bend(640, 623));
    p.lineTo(...bend(640, 440));
    p.closePath();
    return p;
  };

  const neck = bend(797, 217),
    wind = d.ears * 34;
  const head = new Path2D();
  head.moveTo(797, 217);
  head.bezierCurveTo(
    864,
    158,
    916 - wind * 0.6,
    84 + wind * 0.3,
    948 - wind * 1.5,
    wind * 0.5,
  );
  head.bezierCurveTo(991 - wind * 0.8, 30 + wind * 0.3, 1013, 69, 1001, 104);
  head.bezierCurveTo(1060, 104, 1095, 129, 1097.5, 171.5);
  head.lineTo(1197, 172.5);
  head.bezierCurveTo(1210, 245, 1167, 322, 1078, 311);
  head.bezierCurveTo(1020, 304, 965, 325, 919, 366);
  head.closePath();
  const eye = new Path2D();
  eye.moveTo(994.5, 178);
  eye.arc(1022.5, 173, 28.5, Math.PI - 0.17, TAU + 0.17);
  eye.closePath();
  const knot = new Path2D(
    "M797 217L759 156C744 176 740 196 747.500 211.500L721 211.500C722 235 737 249 763 245C773 236 784 229 797 217Z",
  );

  const posed = (draw: () => void) => {
    c.save();
    c.translate(...neck);
    c.rotate(d.tilt);
    c.translate(-797, -217);
    c.translate(858, 0);
    c.scale(d.look, 1);
    c.translate(-858, 0);
    draw();
    c.restore();
  };
  const tied = (draw: () => void) => {
    c.save();
    c.translate(...bend(780, 231));
    c.rotate(d.flop);
    c.translate(-780, -231);
    draw();
    c.restore();
  };

  c.save();
  c.scale(UNIT, UNIT);
  c.translate(-MIDDLE, -FLOOR);
  const scarf = new Path2D();
  scarf.moveTo(...bend(763, 245));
  scarf.lineTo(...bend(828, 485));
  scarf.lineTo(...bend(910, 375));
  scarf.lineTo(...neck);
  scarf.closePath();
  const limbs = [
    hind(d.feet[1]),
    fore(d.feet[3]),
    hind(d.feet[0]),
    fore(d.feet[2]),
  ];
  c.lineJoin = "round";
  c.fillStyle = c.strokeStyle = bg;
  c.lineWidth = 90;
  for (const p of [...limbs, torso, scarf]) c.stroke(p);
  posed(() => c.stroke(head));
  tied(() => c.stroke(knot));
  c.fill(scarf);
  c.fillStyle = P.ink;
  c.fill(limbs[0]);
  c.fill(limbs[1]);
  c.lineWidth = 34;
  for (const p of [limbs[2], limbs[3]]) {
    c.stroke(p);
    c.fill(p);
  }
  c.fill(torso);
  tied(() => c.fill(knot));
  posed(() => {
    c.fillStyle = P.ink;
    c.lineWidth = 44 * clamp(1 - d.look);
    if (d.look < 0.98) c.stroke(head);
    c.fill(head);
    c.fillStyle = bg;
    c.translate(0, 178);
    c.scale(1, 1 - d.blink);
    c.translate(0, -178);
    c.fill(eye);
  });
  if (d.dirty > 0) {
    c.strokeStyle = P.dirt;
    c.lineCap = "round";
    c.lineWidth = 46 * d.dirty;
    const cap = new Path2D();
    cap.moveTo(...bend(330, 322));
    curve(cap, 420, 318, 600, 335, 740, 240);
    c.stroke(cap);
  }
  c.restore();
}

export const gaugeDogScene: Scene = (api) => {
  const rand = api.rand,
    landed = new Set<SceneWord>(),
    drop = new Map<SceneWord, Glyph[]>(),
    clods: Clod[] = [],
    piles: Pile[] = [],
    exits: number[] = [],
    trail: TrailPuff[] = [],
    held: [SceneWord, Glyph][] = [],
    kicked = [0, 0];
  const pen = document.createElement("canvas").getContext("2d")!;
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
    shakeT = -1,
    hop = 0,
    hopV = 0,
    waiting = 0,
    piled = -1,
    blinkAt = 2,
    tailAt = 0,
    tailLine = 0;
  const m: Record<string, number> = {
    sit: 0,
    gallop: 0,
    look: 1,
    tilt: 0,
    ears: 0,
    flop: 0,
    dirty: 1,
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
      return {
        ch,
        w: cw,
        x,
        t: -1,
        sx: 0,
        turn: 0,
        T: 0,
        up: 0,
      };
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
  ) =>
    clods.push({
      line,
      x,
      y,
      vx,
      vy,
      r,
      t: 0,
      a: rand() * 6,
      turn: (rand() - 0.5) * 22,
      deep: rand() < 0.4,
    });
  const burst = (line: number, x: number, dir: number) => {
    for (let i = 0; i < 6; i++)
      toss(
        line,
        x + dir * (4 + i * 2),
        -4 - rand() * 24,
        dir * (20 + rand() * 170),
        -90 - rand() * 190,
        1.3 + rand() * 2.6,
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
      piles.push(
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
    held.push([w, g]);
  }

  /** One push of the back paws throws up dirt and every letter that is ready. */
  function kick(dt: number) {
    const from = X + 7,
      hard = smooth(60, 620, v);
    for (const [w, g] of held) {
      const home = w.x + g.x + g.w / 2,
        gap = w.line === k ? from - home : 0;
      g.t = 0;
      g.sx = clamp(gap * 0.72 + (rand() - 0.5) * 10, -6, 150);
      g.turn = (rand() < 0.5 ? -1 : 1) * (2.4 + rand() * 4.4);
      g.up = 15 + rand() * (14 + 14 * hard);
      g.T = 0.36 + g.up * 0.0052;
      if (rand() < 0.75)
        toss(
          w.line,
          home + g.sx + (rand() - 0.5) * 8,
          -1,
          -20 - rand() * 130,
          -80 - rand() * 210,
          0.9 + rand() * 1.7,
        );
    }
    held.length = 0;
    waiting = dt;
    const n = Math.round(2.5 + 3.5 * hard);
    for (let i = 0; i < n; i++)
      toss(
        k,
        from + rand() * 10,
        -1,
        v * 0.3 - 40 - rand() * (110 + 300 * hard),
        -60 - rand() * (110 + 170 * hard),
        1.2 + rand() * 2.5,
      );
  }

  function leave(dt: number) {
    drive(dt, 1700, 4400);
  }

  function relayout() {
    exits.length = 0;
    piles.length = 0;
    trail.length = 0;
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
    const sitting = mode === "work" && still > 0.3;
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
    const sit = m.sit;
    const d = {
      dirty: m.dirty,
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
      mix(hipY, -10.5, sit) + sh * Math.abs(wob(0.1)) * 0.8,
    ];
    d.sho = [
      mix(half, 6.5, sit),
      mix(shoY, -21.6, sit) + sh * Math.abs(wob(0.03)) * 0.8,
    ];
    const offs = [
      [0, 0],
      [0.5, 0.13],
      [0.5, 0.5],
      [0, -0.36],
    ];
    const stand = [
        [HIND, 0],
        [HIND, 0],
        [FORE, 0],
        [FORE, 0],
      ],
      seat = [
        [-7, 0],
        [-7, 0],
        [FORE, 0],
        [FORE, 0],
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
      f.roll = mix(f.roll, 0, clamp(sit));
      if (hop < 0) {
        f.y += -hop * 0.35 * (hind ? -0.2 : -0.5);
        f.roll += -hop * 0.04;
      }
      if (hind && move > 0.4 && p > duty && kicked[i] !== Math.floor(phase)) {
        kicked[i] = Math.floor(phase);
        d.kick = true;
      }
      return f;
    });

    let back = false,
      tilt = gy * 0.1 + gy * 0.07 * cyc(0.3),
      blink = 0,
      ears = 0.12 + gy * 0.75;
    if (sitting || sit > 0.3) {
      ears = 0;
      const s = still % 2.6;
      if (s > 0.17 && s < 0.37) {
        back = true;
      } else if (s >= 0.37 && s < 2.2) {
        back = true;
        tilt = s > 1.4 ? -0.34 : 0.38;
        if (s < 0.9) blinkAt = Math.max(blinkAt, t + 0.1);
      }
    }
    if (sh) {
      tilt = 0.42 * wob(0.02) * sh;
      blink = 1;
      ears = 0.1;
    }
    spring(m, "tilt", tilt, sh ? 14 : 4.6, sh ? 0.8 : 0.6, dt);
    spring(m, "look", back && !sh ? -1 : 1, 7, 0.85, dt);
    spring(m, "ears", ears, 6, 0.45, dt);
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
    Object.assign(d, {
      look: m.look,
      lean: gy * 26,
      tilt: m.tilt - sit * 0.04,
      ears: m.ears,
      flop: m.flop * 0.9 + gy * 0.32 * Math.sin(t * 31) - gy * 0.1,
      blink,
      wind: gy,
      tail: gy * 24 - sit * 90 + sh * 40 * wob(0.14),
      beat: sitting ? t * TAU * 4.2 : phase * TAU,
      wave: sitting ? 1.9 : 0.15 + gy * 0.5,
    });

    return d;
  }

  function plow(dt: number) {
    const at = X + 12,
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
      trail.push({
        line: k,
        x: tailAt,
        r: (3 + 5.5 * push) * swell,
        life: clamp(300 / v, 0.35, 0.8),
        t: age,
      });
      if (rand() < 0.15 * push + 0.04)
        toss(
          k,
          tailAt,
          -3,
          v * (0.1 + rand() * 0.45),
          -(50 + rand() * 120) * (0.5 + push),
          0.8 + rand() * 1.5,
        );
    }
    for (let i = trail.length - 1; i >= 0; i--) {
      const w = trail[i];
      w.t += dt;
      if (w.t > w.life) trail.splice(i, 1);
    }
  }

  function drawTrail(c: Ctx, P: Paint) {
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
    for (const line of new Set(trail.map((w) => w.line))) {
      const y = base(line) + 1.5,
        runs: Point[][] = [[]];
      for (const w of trail) {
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
      c.fillStyle = P.dirt;
      for (const run of runs)
        if (run.length > 2) {
          const p = ridge(run, y);
          c.fill(p);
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

  function drawRunner(
    c: Ctx,
    P: Paint,
    d: Dog,
    i: number,
    shift: number,
    lo: number,
    hi: number,
  ) {
    const y = base(i),
      dx = xd + shift,
      th = api.theme;
    if (dx - 40 > hi || dx + 60 < lo) return;
    c.save();
    c.beginPath();
    c.rect(lo, y - 120, hi - lo, 122.5);
    c.clip();
    const dy = y + 1.5 + duck(dx, i) + hop;
    c.save();
    c.translate(dx, dy);
    c.scale(S, S);
    drawDog(c, d, P, th.bg);
    c.restore();
    c.restore();
  }

  function drawPile(c: Ctx, P: Paint, f: Pile) {
    const y = base(f.line) + 1.5,
      h = Math.max(0, f.h),
      sq = 1 + (1 - h) * 0.15;
    c.save();
    c.translate(f.x + (f.shiver || 0), y);
    c.scale(f.side * sq * 0.93, h * 0.95);
    const heap = new Path2D("M-46 0L-25 -36L-9 -45L10 -42L24 -28L46 0Z"),
      side = new Path2D("M10 -42L24 -28L46 0H19L12 -19Z");
    c.fillStyle = P.dirt;
    c.fill(heap);
    c.fillStyle = P.deep;
    c.fill(side);
    c.restore();
  }

  return {
    frame(dt) {
      const { front: c, words, bounds, theme } = api,
        P = PAINT[theme.dark ? "dark" : "light"];
      since += dt;
      if (!placed) {
        placed = true;
        X = PL() - 90;
        xd = X + LEAD;
        width = bounds.width;
        piles.push({ line: 0, x: PL(), h: 0, side: -1, hit: false });
      }
      if (width !== bounds.width) {
        width = bounds.width;
        relayout();
      }

      if (mode === "enter") {
        const d0 = piles[0];
        if (since < 0.24) {
          if (d0)
            d0.shiver = Math.sin(since * 75) * 2.4 * smooth(0.06, 0.2, since);
        } else {
          if (d0) d0.shiver = 0;
          if (
            toGoal(dt, Math.max(PL() + 14, -12)) &&
            shakeT < 0 &&
            m.dirty === 1
          )
            shakeT = 0;
        }
        if (shakeT > 0.1 && m.dirty > 0) {
          m.dirty = Math.max(0, m.dirty - dt * 4.5);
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
          m.dirty = 0;
          go("work");
        }
      } else if (mode === "work") work(dt);
      else leave(dt);
      xd = X + LEAD;
      vd = v;

      const d = pose(dt);
      plow(dt);
      drawTrail(api.back, P);
      waiting = held.length ? waiting + dt : 0;
      if ((d.kick && X < bounds.right) || waiting > 0.11) kick(0);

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
          const air = clamp(p / 0.8),
            bounce = clamp((p - 0.8) / 0.2),
            y =
              air < 1
                ? -g.up * 4 * air * (1 - air) + 5 * (1 - air) ** 3
                : -3.5 * 4 * bounce * (1 - bounce),
            turn =
              air < 1
                ? g.turn * (1 - air) ** 1.4
                : 0.09 * Math.sign(g.turn) * Math.sin(bounce * Math.PI);
          c.save();
          c.translate(cx + g.sx * (1 - air) ** 1.25, w.base + y - 4.3);
          c.rotate(turn);
          c.fillStyle = air < 0.3 ? P.deep : theme.fg;
          c.fillText(g.ch, 0, 4.3);
          c.restore();
        }
      }

      for (let i = piles.length - 1; i >= 0; i--) {
        const f = piles[i],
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
        if (passed && f.h < 0.03) piles.splice(i, 1);
      }

      const lo =
        exits[k - 1] != null || (k === 0 && mode === "enter") || api.t < 1.5
          ? PL()
          : -1e4;
      const wrap = exits[k];
      drawRunner(c, P, d, k, 0, lo, wrap ?? 1e5);
      if (wrap != null) drawRunner(c, P, d, k + 1, PL() - wrap, PL(), 1e5);
      for (const f of piles) drawPile(c, P, f);

      for (let i = clods.length - 1; i >= 0; i--) {
        const f = clods[i];
        f.t += dt;
        if (f.y < 0) {
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          f.vy += 900 * dt;
          f.a += dt * f.turn;
          if (f.y >= 0) {
            f.y = 0;
            f.t = 0;
            f.land = true;
          }
        }
        if (f.land && f.t > 0.16) {
          clods.splice(i, 1);
          continue;
        }
        const q = f.r * (f.land ? 1 - f.t / 0.17 : 1);
        c.save();
        c.translate(f.x, base(f.line) + f.y - q * 0.5);
        c.rotate(f.a);
        c.beginPath();
        c.moveTo(-q * 1.1, q * 0.5);
        c.lineTo(-q * 0.4, -q * 0.9);
        c.lineTo(q * 0.9, -q * 0.6);
        c.lineTo(q, q * 0.7);
        c.closePath();
        c.fillStyle = f.deep ? P.deep : P.dirt;
        c.fill();
        c.restore();
      }
      return (
        mode === "leave" &&
        X > bounds.right + 20 &&
        !clods.length &&
        !trail.length &&
        words.every((w) => landed.has(w))
      );
    },
  };
};
