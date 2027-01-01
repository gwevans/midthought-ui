"use client";

import {
  SceneText,
  type SceneTextProps,
} from "@/registry/stream-text/scene/scene-text";
import { roadrunnerScene } from "@/registry/stream-text/roadrunner/roadrunner-scene";

export function Roadrunner(props: SceneTextProps) {
  return <SceneText scene={roadrunnerScene} {...props} />;
}
