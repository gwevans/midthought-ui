"use client";

import {
  SceneText,
  type SceneTextProps,
} from "@/registry/stream-text/scene/scene-text";
import { sledDogScene } from "@/registry/stream-text/sled-dog/sled-dog-scene";

export function SledDog(props: SceneTextProps) {
  return <SceneText scene={sledDogScene} {...props} />;
}
