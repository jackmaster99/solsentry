import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DATA = join(ROOT, "docs", "data");

export async function load(name, fallback) {
  try { return JSON.parse(await readFile(join(DATA, name), "utf8")); } catch { return structuredClone(fallback); }
}
export async function save(name, value) {
  await mkdir(DATA, { recursive: true });
  await writeFile(join(DATA, name), JSON.stringify(value, null, 1) + "\n");
}
