// jobs.ts: Lesson 14. Deploy jobs that are waiting for a push.
// Every job gets its own random webhook token. Like the keys in Lesson 8,
// we store only a SHA-256 hash of it: whoever reads this file still cannot fake a push.
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

export type Job = { issue: number; branch: string; task?: string };

const DIR = new URL("../data/", import.meta.url);
const FILE = new URL("jobs.json", DIR);

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const load = (): Record<string, Job> => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {});
const save = (jobs: Record<string, Job>) => {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(FILE, JSON.stringify(jobs, null, 2) + "\n");
};

// A new job: returns the token. It goes to deploy-agent once and is never stored.
export function newJob(issue: number, branch: string): string {
  const token = "wh_" + randomBytes(16).toString("hex");
  save({ ...load(), [hash(token)]: { issue, branch } });
  return token;
}

// After SendMessage we know the task id: the token now belongs to that one task.
export function bindTask(token: string, task: string) {
  const jobs = load();
  jobs[hash(token)].task = task;
  save(jobs);
}

// Which job does this token belong to? undefined = not a token we handed out.
export function jobFor(token: string): (Job & { key: string }) | undefined {
  const key = hash(token);
  const job = load()[key];
  return job && { ...job, key };
}

// Jobs still waiting, for the catch-up after the bot was down.
export const openJobs = () => Object.entries(load()).map(([key, job]) => ({ ...job, key }));

// The job ended: its token is dead. A copy of the same push later gets a 401.
export function endJob(key: string) {
  const jobs = load();
  delete jobs[key];
  save(jobs);
}
