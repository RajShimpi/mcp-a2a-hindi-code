// live.ts: Lesson 16. Watch data/issues.json and work out WHAT changed.
// Every writer counts: our own tools, the stdio copy of issue-mcp, a script, a hand edit.
// So the server tells clients about changes in the DATA, not only about its own tool calls.
import { mkdirSync, watch } from "node:fs";
import { DIR, load } from "./store.js";

export type Change = {
  ids: number[];        // issues that are different now (new, changed or removed)
  openChanged: boolean; // the list behind issues://open is different
  listChanged: boolean; // an issue was added or removed: resources/list is different
};
type Listener = (c: Change) => void;

const listeners = new Set<Listener>();
let last = new Map<number, string>();
let timer: NodeJS.Timeout | undefined;

function snapshot() {
  return new Map(load().map((i) => [i.id, JSON.stringify(i)]));
}

function check() {
  let now: Map<number, string>;
  try { now = snapshot(); } catch { return; } // half-written file (an editor): wait for the next event
  const ids = [...new Set([...last.keys(), ...now.keys()])].filter((id) => last.get(id) !== now.get(id));
  if (!ids.length) return;
  const isOpen = (m: Map<number, string>, id: number) => m.get(id)?.includes('"status":"open"') ?? false;
  const change: Change = {
    ids,
    openChanged: ids.some((id) => isOpen(last, id) || isOpen(now, id)),
    listChanged: ids.some((id) => !last.has(id) || !now.has(id)),
  };
  last = now;
  for (const l of listeners) l(change);
}

// Watch the FOLDER, not the file: save() writes a temp file and renames it, so the file is replaced.
// One save can fire several events: wait 100 ms and check once.
let watching = false;
function start() {
  if (watching) return;
  watching = true;
  mkdirSync(DIR, { recursive: true });
  last = snapshot();
  watch(DIR, (_event, name) => {
    if (name !== "issues.json") return;
    clearTimeout(timer);
    timer = setTimeout(check, 100);
  }).unref(); // the watcher alone must not keep a process alive
}

export function onChange(listener: Listener) {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}
