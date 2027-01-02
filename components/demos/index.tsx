import type { ComponentType } from "react";
import { SceneDemo, SceneRecording } from "./scene-demo";

export const demos: Record<string, ComponentType> = {
  flashlight: () => <SceneDemo name="flashlight" />,
  "sled-dog": () => <SceneDemo name="sled-dog" />,
  roadrunner: () => <SceneDemo name="roadrunner" />,
  "gauge-dog": () => <SceneDemo name="gauge-dog" />,
};

export const recordings: Record<string, ComponentType> = {
  flashlight: () => <SceneRecording name="flashlight" />,
  "sled-dog": () => <SceneRecording name="sled-dog" />,
  roadrunner: () => <SceneRecording name="roadrunner" />,
  "gauge-dog": () => <SceneRecording name="gauge-dog" />,
};
