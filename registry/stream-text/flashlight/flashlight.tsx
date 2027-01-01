"use client";

import { cn } from "cn";
import {
  SceneText,
  type SceneTextProps,
} from "@/registry/stream-text/scene/scene-text";
import { flashlightScene } from "@/registry/stream-text/flashlight/flashlight-scene";

export function Flashlight({ className, ...props }: SceneTextProps) {
  return (
    <SceneText
      scene={flashlightScene}
      className={cn("pb-32", className)}
      {...props}
    />
  );
}
