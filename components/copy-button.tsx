"use client";

import { useEffect, useState } from "react";
import { DemoButton } from "./demo-button";

const LABELS = { idle: "Copy", copied: "Copied", failed: "Failed" };

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<keyof typeof LABELS>("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 1500);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <DemoButton
      aria-label={state === "idle" ? label : LABELS[state]}
      className="w-20 shrink-0"
      onClick={() =>
        navigator.clipboard.writeText(value).then(
          () => setState("copied"),
          () => setState("failed"),
        )
      }
    >
      {LABELS[state]}
    </DemoButton>
  );
}
