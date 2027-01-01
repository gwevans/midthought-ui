import {
  clamp,
  type Scene,
  type SceneApi,
  type SceneWord,
} from "@/registry/stream-text/scene/scene";

const LONGEST_FRAME_MS = 40;

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function findClip(element: HTMLElement) {
  let parent = element.parentElement;
  while (parent && parent !== document.body) {
    const { overflowX, overflowY } = getComputedStyle(parent);
    if (overflowX !== "visible" || overflowY !== "visible") return parent;
    parent = parent.parentElement;
  }
  return null;
}

function clipRect(clip: HTMLElement | null) {
  if (!clip) {
    const { clientWidth, clientHeight } = document.documentElement;
    return { left: 0, top: 0, width: clientWidth, height: clientHeight };
  }
  const rect = clip.getBoundingClientRect();
  return {
    left: rect.left + clip.clientLeft,
    top: rect.top + clip.clientTop,
    width: clip.clientWidth,
    height: clip.clientHeight,
  };
}

const createPen = (options?: CanvasRenderingContext2DSettings) =>
  document.createElement("canvas").getContext("2d", options)!;

export function startScene(text: HTMLElement, scene: Scene) {
  const clip = findClip(text);
  const style = getComputedStyle(text);
  const swatch = createPen({ willReadFrequently: true });
  const ruler = createPen();
  const [back, front] = [-1, 1].map((layer) => {
    const pen = createPen();
    pen.canvas.ariaHidden = "true";
    pen.canvas.style.cssText = `position:absolute;max-width:none;pointer-events:none;z-index:${layer}`;
    text.append(pen.canvas);
    return pen;
  });

  const api: SceneApi = {
    back,
    front,
    words: [],
    lines: [],
    bounds: { left: 0, right: 0, top: 0, bottom: 0, width: 0 },
    theme: { dark: false, fg: "", bg: "", rgb: [0, 0, 0], fontFamily: "" },
    ended: false,
    t: 0,
    rand: seeded(7),
    show(word, visible = true) {
      if (word.visible === visible) return;
      word.visible = visible;
      word.host.style.visibility = visible ? "" : "hidden";
      if (visible) delete word.host.parentElement?.dataset.pending;
    },
    wipe(word, from, to) {
      api.show(word, to > from);
      word.ink.style.clipPath =
        from <= 0 && to >= 1
          ? ""
          : `inset(-6px ${(1 - clamp(to)) * 100}% -6px ${clamp(from) * 100}%)`;
    },
    put(word, x, y, turn = 0) {
      api.show(word);
      word.ink.style.transform = `translate(${x}px,${y}px) rotate(${turn}rad)`;
    },
    clear(word) {
      api.show(word);
      word.ink.style.cssText = "";
    },
  };

  function readColor(color: string) {
    swatch.clearRect(0, 0, 1, 1);
    swatch.fillStyle = color;
    swatch.fillRect(0, 0, 1, 1);
    return [...swatch.getImageData(0, 0, 1, 1).data];
  }

  function readTheme() {
    const fg = style.color;
    const rgb = readColor(fg).slice(0, 3);
    let bg = rgb[1] > 127 ? "#121212" : "#ffffff";
    for (let box: HTMLElement | null = text; box; box = box.parentElement) {
      const { backgroundColor } = getComputedStyle(box);
      if (readColor(backgroundColor)[3] < 128) continue;
      bg = backgroundColor;
      break;
    }
    const dark = readColor(bg)[1] < 128;
    Object.assign(api.theme, {
      dark,
      fg,
      bg,
      rgb,
      fontFamily: style.fontFamily,
    });
  }

  function place() {
    if (style.color !== api.theme.fg) readTheme();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const snap = (value: number) => Math.round(value * dpr) / dpr;
    const box = clipRect(clip);
    const origin = text.getBoundingClientRect();
    const left = snap(box.left) - origin.left;
    const top = snap(box.top) - origin.top;
    const width = Math.round(box.width * dpr);
    const height = Math.round(box.height * dpr);
    for (const pen of [back, front]) {
      const { canvas } = pen;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        canvas.style.width = `${box.width}px`;
        canvas.style.height = `${box.height}px`;
      }
      canvas.style.left = `${left}px`;
      canvas.style.top = `${top}px`;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, width, height);
      pen.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
    }
    Object.assign(api.bounds, {
      left,
      right: left + box.width,
      top,
      bottom: top + box.height,
      width: text.offsetWidth,
    });
  }

  function measure(word: SceneWord, origin: DOMRect) {
    const { lines } = api;
    const rect = word.host.getBoundingClientRect();
    const { fontWeight, fontSize, fontFamily } = getComputedStyle(word.ink);
    word.x = rect.left - origin.left;
    word.y = rect.top - origin.top;
    word.w = rect.width;
    word.h = rect.height;
    word.font = `${fontWeight} ${fontSize} ${fontFamily}`;
    ruler.font = word.font;
    const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } =
      ruler.measureText("x");
    word.base = word.y + (word.h - ascent - descent) / 2 + ascent;

    let line = lines.at(-1);
    if (!line || Math.abs(line.y - word.y) > 6) {
      if (line) line.full = true;
      const { x, y, h, base } = word;
      line = { y, h, base, x0: x, x1: x, full: false };
      lines.push(line);
    }
    line.x1 = word.x + word.w;
    word.line = lines.length - 1;
  }

  function closeLastLine() {
    const line = api.lines.at(-1);
    if (line && api.ended) line.full = true;
  }

  function remeasure() {
    const origin = text.getBoundingClientRect();
    api.lines.length = 0;
    for (const word of api.words) measure(word, origin);
    closeLastLine();
  }

  let textWidth = text.offsetWidth;
  const resizes = new ResizeObserver(() => {
    if (textWidth === text.offsetWidth) return;
    textWidth = text.offsetWidth;
    remeasure();
  });
  resizes.observe(text);
  document.fonts.addEventListener("loadingdone", remeasure);

  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    resizes.disconnect();
    document.fonts.removeEventListener("loadingdone", remeasure);
    back.canvas.remove();
    front.canvas.remove();
    for (const word of api.words) api.clear(word);
  }

  function sync(ended: boolean) {
    if (stopped) return;
    const hosts = text.querySelectorAll<HTMLElement>("[data-word]");
    const origin = text.getBoundingClientRect();
    for (let index = api.words.length; index < hosts.length; index++) {
      const host = hosts[index];
      const ink = host.firstElementChild as HTMLElement;
      const word: SceneWord = {
        text: host.textContent ?? "",
        index,
        born: api.t,
        line: 0,
        x: 0,
        y: 0,
        w: 0,
        h: 0,
        base: 0,
        font: "",
        visible: true,
        ink,
        host,
      };
      const block = host.parentElement;
      if (block?.firstElementChild === host) block.dataset.pending = "";
      api.show(word, false);
      api.words.push(word);
      measure(word, origin);
    }
    api.ended = ended;
    closeLastLine();
  }

  readTheme();
  const player = scene(api);
  let last = performance.now();
  let frame = requestAnimationFrame(function tick(now) {
    const elapsed = clamp(now - last, 0, LONGEST_FRAME_MS) / 1000;
    last = now;
    api.t += elapsed;
    place();
    let done = true;
    try {
      done = player.frame(elapsed);
    } finally {
      if (done) stop();
      else frame = requestAnimationFrame(tick);
    }
  });

  return { sync, stop };
}
