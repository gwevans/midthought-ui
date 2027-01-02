"use client";

import {
  SceneText,
  type SceneTextProps,
} from "@/registry/stream-text/scene/scene-text";
import { gaugeDogScene } from "@/registry/stream-text/gauge-dog/gauge-dog-scene";

export function GaugeDog(props: SceneTextProps) {
  return <SceneText scene={gaugeDogScene} {...props} />;
}
