"use client";

import { StreamText } from "@/registry/stream-text/stream-text/stream-text";
import { DemoButton } from "@/components/demo-button";
import { useFakeStream } from "./use-fake-stream";

const ANSWER =
  "Signups grew most in March, after the pricing page changed. Teams on the annual plan drove nearly all of the increase, and they invited more people in their first week.";

export function StreamTextDemo({ recording = false }: { recording?: boolean }) {
  const { text, status, setStatus, replay, showEmpty } = useFakeStream(ANSWER, {
    loop: recording,
  });
  const active = status === "waiting" || status === "streaming";

  if (recording) {
    return (
      <StreamText
        text={text}
        status={status}
        className="h-[5lh] w-full max-w-2xl text-3xl leading-relaxed"
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <StreamText
        text={text}
        status={status}
        className="min-h-[9lh] text-lg leading-relaxed sm:min-h-[6lh]"
      />
      <div className="flex flex-wrap gap-2">
        <DemoButton
          primary
          className="w-20"
          onClick={active ? () => setStatus("stopped") : replay}
        >
          {active ? "Stop" : "Replay"}
        </DemoButton>
        <DemoButton onClick={() => setStatus("error")}>Show error</DemoButton>
        <DemoButton onClick={showEmpty}>Show empty</DemoButton>
      </div>
    </div>
  );
}
