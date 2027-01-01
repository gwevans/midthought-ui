import { readFile } from "node:fs/promises";
import path from "node:path";
import registry from "@/registry.json";

export const items = registry.items;

export function getItem(name: string) {
  return items.find((item) => item.name === name);
}

export function readSources(files: { path: string }[]) {
  return Promise.all(
    files.map(async (file) => ({
      name: path.basename(file.path),
      code: await readFile(
        path.join(/* turbopackIgnore: true */ process.cwd(), file.path),
        "utf8",
      ),
    })),
  );
}
