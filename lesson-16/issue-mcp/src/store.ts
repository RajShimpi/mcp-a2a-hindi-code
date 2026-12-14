// store.ts: issues live in data/issues.json, so they survive a restart and every client sees the same list.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";

export type Priority = "P0" | "P1" | "P2" | "P3";
export type Issue = {
  id: number; title: string; priority: Priority | null;
  status: "open" | "closed"; assignee: string | null; body: string;
};

export const DIR = new URL("../data/", import.meta.url);
const FILE = new URL("issues.json", DIR);

// First run only: start with the sample issues from lesson 4.
const SAMPLE: Issue[] = [
  { id: 1, title: "Login page crashes on Safari", priority: "P0", status: "open", assignee: null, body: "Safari 18, every user." },
  { id: 2, title: "Checkout page takes 8 seconds", priority: "P1", status: "open", assignee: null, body: "Started after Monday's deploy." },
  { id: 3, title: "Spelling mistake in footer", priority: "P3", status: "open", assignee: null, body: "'Contcat us' should be 'Contact us'." },
  { id: 4, title: "Password reset email goes to wrong user", priority: "P0", status: "open", assignee: null, body: "User A asked, user B got the link." },
  { id: 5, title: "Search finds nothing for Hindi text", priority: "P1", status: "open", assignee: null, body: "English search works." },
  { id: 6, title: "Dark mode button color is off", priority: "P3", status: "open", assignee: null, body: "Grey on grey, hard to read." },
];

// Read the file on every call: another process (or another teammate) may have changed it.
export function load(): Issue[] {
  if (!existsSync(FILE)) return structuredClone(SAMPLE);
  return JSON.parse(readFileSync(FILE, "utf8"));
}

// Write a temp file, then rename it: a crash mid-write never leaves a half-written issues.json.
export function save(issues: Issue[]) {
  mkdirSync(DIR, { recursive: true });
  const tmp = new URL("issues.json.tmp", DIR);
  writeFileSync(tmp, JSON.stringify(issues, null, 2) + "\n");
  renameSync(tmp, FILE);
}
