// clients.ts: the apps that may ask for tokens, and the MOST each one may ever get.
// Like the deploy keys in Lesson 8, we store only a SHA-256 hash of each secret, never the secret itself.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

export type App = { secretHash: string; scopes: string[] };

const DIR = new URL("../data/", import.meta.url);
const FILE = new URL("clients.json", DIR);

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const load = (): Record<string, App> => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {});

// Register an app. Returns its secret: shown once, never stored.
export function newClient(id: string, scopes: string[]): string {
  const secret = "cs_" + randomBytes(24).toString("hex");
  const apps = load();
  apps[id] = { secretHash: hash(secret), scopes };
  mkdirSync(DIR, { recursive: true });
  writeFileSync(FILE, JSON.stringify(apps, null, 2) + "\n");
  return secret;
}

// Is this the real app? undefined = unknown id or wrong secret.
export function checkClient(id: string, secret: string): App | undefined {
  const app = load()[id];
  if (!app) return undefined;
  const same = timingSafeEqual(Buffer.from(hash(secret), "hex"), Buffer.from(app.secretHash, "hex"));
  return same ? app : undefined;
}
