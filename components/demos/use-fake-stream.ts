"use client";

import { useCallback, useEffect, useState } from "react";
import type { StreamStatus } from "@/registry/stream-text/lib/use-smooth-text";

const WAIT_MS = 900;
const HOLD_MS = 2200;

// Uneven on purpose: real model output arrives in bursts and stalls.
const TOKEN_DELAYS_MS = [20, 35, 15, 160, 25, 20, 60, 15, 240, 30];

export function useFakeStream(
  source: string,
  { loop = false, holdMs = HOLD_MS, pauseAt = -1, pauseMs = 0 } = {},
) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<StreamStatus>("waiting");

  useEffect(() => {
    if (status === "waiting") {
      const timer = setTimeout(() => setStatus("streaming"), WAIT_MS);
      return () => clearTimeout(timer);
    }
    if (status === "streaming") {
      const step = Math.floor(text.length / 5);
      const timer = setTimeout(
        () => {
          const next = source.slice(0, text.length + 5);
          setText(next);
          if (next.length === source.length) setStatus("done");
        },
        TOKEN_DELAYS_MS[step % TOKEN_DELAYS_MS.length] +
          (step === Math.floor(pauseAt / 5) ? pauseMs : 0),
      );
      return () => clearTimeout(timer);
    }
    if (status === "done" && loop) {
      const timer = setTimeout(() => {
        setText("");
        setStatus("waiting");
      }, holdMs);
      return () => clearTimeout(timer);
    }
  }, [holdMs, loop, pauseAt, pauseMs, source, status, text]);

  const replay = useCallback(() => {
    setText("");
    setStatus("waiting");
  }, []);

  const showEmpty = useCallback(() => {
    setText("");
    setStatus("done");
  }, []);

  return { text, status, setStatus, replay, showEmpty };
}
