"use client";

import type { ComponentType } from "react";
import { cn } from "cn";
import { DemoButton } from "@/components/demo-button";
import { Flashlight } from "@/registry/stream-text/flashlight/flashlight";
import { GaugeDog } from "@/registry/stream-text/gauge-dog/gauge-dog";
import { Roadrunner } from "@/registry/stream-text/roadrunner/roadrunner";
import type { SceneTextProps } from "@/registry/stream-text/scene/scene-text";
import { SledDog } from "@/registry/stream-text/sled-dog/sled-dog";
import { useFakeStream } from "./use-fake-stream";

const QUESTION = "Why is the sky blue?";

const ANSWER = `Sunlight looks white, but it is a mix of every color. When it reaches the air, some colors bounce around more than others.

- **Blue light scatters.** It has short waves, so tiny bits of air send it in every direction.
- **Red light passes through.** Its longer waves mostly travel straight on to the ground.
- **Your eyes do the rest.** They see blue better than violet, so the sky looks blue.

At sunset, the light crosses much more air. Most of the blue is gone by then, so you see the reds and oranges that are left.`;

const SCENES = {
  flashlight: Flashlight,
  "sled-dog": SledDog,
  roadrunner: Roadrunner,
  "gauge-dog": GaugeDog,
} satisfies Record<string, ComponentType<SceneTextProps>>;

const DARK =
  "scheme-dark bg-[#212121] text-[#ececec] [--muted-foreground:#a8a8a8] [--destructive:oklch(0.704_0.191_22)]";

type SceneName = keyof typeof SCENES;

const surface = (name: SceneName) => name === "flashlight" && DARK;

function Question({ dark }: { dark: boolean }) {
  return (
    <p
      className={cn(
        "mb-8 ml-auto w-fit rounded-3xl px-4 py-1 leading-8",
        dark ? "bg-white/10" : "bg-muted",
      )}
    >
      {QUESTION}
    </p>
  );
}

export function SceneDemo({ name }: { name: SceneName }) {
  const { text, status, setStatus, replay, showEmpty } = useFakeStream(ANSWER, {
    pauseAt: 190,
    pauseMs: 1300,
  });
  const active = status === "waiting" || status === "streaming";
  const Scene = SCENES[name];

  return (
    <div className="-m-6 sm:-m-8">
      <div
        className={cn(
          "flex h-[36rem] flex-col-reverse overflow-x-hidden overflow-y-auto px-6 pt-6 font-chat [scrollbar-width:none] sm:px-8",
          surface(name),
        )}
      >
        <div className="mb-auto">
          <Question dark={name === "flashlight"} />
          <Scene text={text} status={status} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-t p-4 sm:px-8">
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

export function SceneRecording({ name }: { name: SceneName }) {
  const { text, status } = useFakeStream(ANSWER, {
    loop: true,
    holdMs: 5500,
    pauseAt: 190,
    pauseMs: 1300,
  });
  const Scene = SCENES[name];

  return (
    <div
      className={cn(
        "fixed inset-0 overflow-hidden px-6 pt-12 font-chat",
        surface(name),
      )}
    >
      <div className="mx-auto max-w-[45rem]">
        <Question dark={name === "flashlight"} />
        <Scene text={text} status={status} />
      </div>
    </div>
  );
}
