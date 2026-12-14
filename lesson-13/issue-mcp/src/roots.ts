// roots.ts: list the files under one root folder, and never leave it.
import { readdirSync } from "node:fs";
import { join } from "node:path";

export function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue; // no deps, no hidden files (.git, .env)
    if (entry.isSymbolicLink()) continue;                                      // a link could point outside the root
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (entry.isFile()) yield path;
  }
}
