"use client";

import { useEffect, useRef, useState } from "react";

export type StreamStatus =
  | "waiting"
  | "streaming"
  | "done"
  | "stopped"
  | "error";

const MIN_CHARS_PER_SECOND = 40;
const CATCH_UP_SECONDS = 0.5;
const LONGEST_HELD_WORD = 24;

// Holding back a partial word stops it from jumping to the next line mid-word.
function lastWordEnd(text: string, position: number, complete: boolean) {
  if (complete && position >= text.length) return text.length;
  const limit = Math.max(0, position - LONGEST_HELD_WORD);
  for (let index = position; index >= limit; index--) {
    if (index === 0 || /\s/.test(text.charAt(index))) return index;
  }
  const splitsSurrogatePair = /[\uDC00-\uDFFF]/.test(text.charAt(position));
  return splitsSurrogatePair ? position - 1 : position;
}

export function useSmoothText(text: string, status: StreamStatus) {
  const [shown, setShown] = useState(() =>
    status === "streaming" ? 0 : text.length,
  );
  const position = useRef(shown);
  const latest = useRef({ text, complete: false });

  useEffect(() => {
    latest.current = { text, complete: status === "done" };
  }, [text, status]);

  const end = Math.min(shown, text.length);
  const running =
    status === "waiting" ||
    status === "streaming" ||
    (status === "done" && end < text.length);

  useEffect(() => {
    if (!running) return;
    let previous = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const { text, complete } = latest.current;
      const elapsed = Math.max(0, now - previous) / 1000;
      previous = now;

      const start = Math.min(position.current, text.length);
      const speed = Math.max(
        MIN_CHARS_PER_SECOND,
        (text.length - start) / CATCH_UP_SECONDS,
      );
      position.current = Math.min(text.length, start + speed * elapsed);
      setShown(lastWordEnd(text, Math.floor(position.current), complete));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [running]);

  return status === "error" ? text : text.slice(0, end);
}
