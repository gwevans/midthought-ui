"use client";

import type { ComponentProps } from "react";
import { cn } from "cn";
import {
  useSmoothText,
  type StreamStatus,
} from "@/registry/stream-text/lib/use-smooth-text";

type StreamTextProps = Omit<ComponentProps<"div">, "children"> & {
  text: string;
  status: StreamStatus;
  waitingLabel?: string;
  emptyLabel?: string;
  errorMessage?: string;
};

export function StreamText({
  text,
  status,
  waitingLabel = "Thinking",
  emptyLabel = "No response",
  errorMessage = "The response failed.",
  className,
  ...props
}: StreamTextProps) {
  const visible = useSmoothText(text, status);
  const active = status === "waiting" || status === "streaming";
  const placeholder = active ? waitingLabel : emptyLabel;

  return (
    <div
      aria-busy={active}
      className={cn("min-h-[1lh] whitespace-pre-wrap wrap-anywhere", className)}
      {...props}
    >
      {visible}
      {!visible && status !== "error" && (
        <span className="text-muted-foreground">{placeholder}</span>
      )}
      {status === "error" && (
        <p role="alert" className={cn("text-destructive", visible && "mt-3")}>
          {errorMessage}
        </p>
      )}
    </div>
  );
}
