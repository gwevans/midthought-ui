"use client";

import {
  Fragment,
  memo,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { cn } from "cn";
import type { Scene } from "@/registry/stream-text/scene/scene";
import { startScene } from "@/registry/stream-text/scene/scene-stage";

export type StreamStatus =
  "waiting" | "streaming" | "done" | "stopped" | "error";

export type SceneTextProps = Omit<ComponentProps<"div">, "children"> & {
  /** Plain text. Lines that start with "- " become bullets, and **text** becomes bold. */
  text: string;
  status: StreamStatus;
  waitingLabel?: string;
  emptyLabel?: string;
  errorMessage?: string;
};

type Block = { list: boolean; spaced: boolean; lines: string[] };

const BULLET = /^[-*•]\s+/;

function splitBlocks(text: string, complete: boolean) {
  const blocks: Block[] = [];
  const settled = complete ? text : text.replace(/\S+$/, "");
  let gap = false;
  for (const raw of settled.split("\n")) {
    const line = raw.trim();
    if (!line || (!complete && /^[-*•]$/.test(line))) {
      gap = true;
      continue;
    }
    const list = BULLET.test(line);
    const source = line.replace(BULLET, "");
    const previous = blocks.at(-1);
    if (list && previous?.list) previous.lines.push(source);
    else {
      const spaced = !!previous && (gap || list || previous.list);
      blocks.push({ list, spaced, lines: [source] });
    }
    gap = false;
  }
  return blocks;
}

function splitWords(line: string) {
  let bold = false;
  return line.split(/\s+/).map((raw) => {
    let text = raw;
    if (/^\*\*[^*]/.test(text)) {
      bold = true;
      text = text.slice(2);
    }
    const word = { text, bold };
    if (bold && /\*\*\p{P}*$/u.test(text)) {
      word.text = text.replace(/\*\*(?=\p{P}*$)/u, "");
      bold = false;
    }
    return word;
  });
}

const Words = memo(function Words({ line }: { line: string }) {
  return splitWords(line).map(({ text, bold }, index) => (
    <Fragment key={index}>
      {index > 0 && " "}
      <span
        data-word
        className="relative inline-block max-w-full whitespace-pre-wrap"
      >
        <span className={cn("inline-block", bold && "font-semibold")}>
          {text}
        </span>
      </span>
    </Fragment>
  ));
});

function Performance({
  text,
  active,
  scene,
}: {
  text: string;
  active: boolean;
  scene: Scene;
}) {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<ReturnType<typeof startScene>>(null);
  const [live] = useState(active);

  useLayoutEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!live || calm || !box.current) return;
    const current = startScene(box.current, scene);
    stage.current = current;
    return () => {
      current.stop();
      stage.current = null;
    };
  }, [live, scene]);

  useLayoutEffect(() => {
    stage.current?.sync(!active);
  }, [text, active, scene]);

  return (
    <div ref={box} className="relative isolate">
      {splitBlocks(text, !active).map(({ list, spaced, lines }, index) =>
        list ? (
          <ul key={index} className={cn("list-disc pl-6", spaced && "mt-4")}>
            {lines.map((line, item) => (
              <li
                key={item}
                className={cn(
                  "pl-1 marker:text-muted-foreground data-pending:marker:text-transparent",
                  item > 0 && "mt-2",
                )}
              >
                <Words line={line} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={index} className={cn(spaced && "mt-4")}>
            <Words line={lines[0]} />
          </p>
        ),
      )}
    </div>
  );
}

export function SceneText({
  text,
  status,
  scene,
  waitingLabel = "Thinking",
  emptyLabel = "No response",
  errorMessage = "The response failed.",
  className,
  ...props
}: SceneTextProps & { scene: Scene }) {
  const active = status === "waiting" || status === "streaming";
  const [previous, setPrevious] = useState({ text, active, run: 0 });
  let { run } = previous;

  if (previous.text !== text || previous.active !== active) {
    const continues = text.startsWith(previous.text.trimEnd());
    const restarted = active && !previous.active && !text;
    if (!continues || restarted) run++;
    setPrevious({ text, active, run });
  }

  return (
    <div
      aria-busy={active}
      className={cn("min-h-[1lh] text-base leading-8 wrap-anywhere", className)}
      {...props}
    >
      {!text.trim() && status !== "error" && (
        <p
          className={cn(
            "text-muted-foreground",
            active && "motion-safe:sr-only",
          )}
        >
          {active ? waitingLabel : emptyLabel}
        </p>
      )}
      <Performance key={run} text={text} active={active} scene={scene} />
      {status === "error" && (
        <p role="alert" className={cn("text-destructive", text && "mt-4")}>
          {errorMessage}
        </p>
      )}
    </div>
  );
}
