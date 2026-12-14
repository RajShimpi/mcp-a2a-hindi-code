// keys.ts: one API key per teammate. We store only a SHA-256 hash of each key, never the key itself.
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

export type Role = "builder" | "deployer";
export type Member = { name: string; role: Role };

const DIR = new URL("../data/", import.meta.url);
const FILE = new URL("keys.json", DIR);

const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const load = (): Record<string, Member> => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {});

// Make a new key, save its hash, return the key. It is shown once and never stored.
export function newKey(name: string, role: Role): string {
  const key = "dk_" + randomBytes(16).toString("hex");
  const keys = load();
  keys[hash(key)] = { name, role };
  mkdirSync(DIR, { recursive: true });
  writeFileSync(FILE, JSON.stringify(keys, null, 2) + "\n");
  return key;
}

// Who owns this key? undefined = unknown key.
export const whoHas = (key: string): Member | undefined => load()[hash(key)];
