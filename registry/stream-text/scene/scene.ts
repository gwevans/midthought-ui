export type SceneWord = {
  text: string;
  index: number;
  /** Scene time in seconds when the word arrived. */
  born: number;
  line: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Text baseline. */
  base: number;
  font: string;
  visible: boolean;
  /** The element to style. `host` keeps the layout box. */
  ink: HTMLElement;
  host: HTMLElement;
};

export type SceneLine = {
  y: number;
  h: number;
  base: number;
  x0: number;
  x1: number;
  /** True when no more words can land on this line. */
  full: boolean;
};

export type SceneApi = {
  back: CanvasRenderingContext2D;
  front: CanvasRenderingContext2D;
  words: SceneWord[];
  lines: SceneLine[];
  /** The visible area in text coordinates. `width` is the text width. */
  bounds: {
    left: number;
    right: number;
    top: number;
    bottom: number;
    width: number;
  };
  theme: {
    dark: boolean;
    fg: string;
    bg: string;
    /** `fg` as red, green and blue from 0 to 255. */
    rgb: number[];
    fontFamily: string;
  };
  ended: boolean;
  /** Scene time in seconds. */
  t: number;
  rand(): number;
  show(word: SceneWord, visible?: boolean): void;
  wipe(word: SceneWord, from: number, to: number): void;
  put(word: SceneWord, x: number, y: number, turn?: number): void;
  clear(word: SceneWord): void;
};

export type Scene = (api: SceneApi) => {
  /** Draws one frame. Returns true when every word is shown and the stage is empty. */
  frame(dt: number): boolean;
};

export const clamp = (x: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, x));

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const smooth = (from: number, to: number, x: number) => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};
