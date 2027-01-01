import type { ComponentType } from "react";
import { SceneDemo, SceneRecording } from "./scene-demo";
import { StreamTextDemo } from "./stream-text-demo";

export const demos: Record<string, ComponentType> = {
  "stream-text": StreamTextDemo,
  flashlight: () => <SceneDemo name="flashlight" />,
  "sled-dog": () => <SceneDemo name="sled-dog" />,
  roadrunner: () => <SceneDemo name="roadrunner" />,
};

export const recordings: Record<string, ComponentType> = {
  "stream-text": () => <StreamTextDemo recording />,
  flashlight: () => <SceneRecording name="flashlight" />,
  "sled-dog": () => <SceneRecording name="sled-dog" />,
  roadrunner: () => <SceneRecording name="roadrunner" />,
};
