import type { ComponentType } from "react";
import { StreamTextDemo } from "./stream-text-demo";

export const demos: Record<string, ComponentType> = {
  "stream-text": StreamTextDemo,
};

export const recordings: Record<string, ComponentType> = {
  "stream-text": () => <StreamTextDemo recording />,
};
