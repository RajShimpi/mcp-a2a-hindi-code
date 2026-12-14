// recover.ts: Lesson 15. What about a job that was RUNNING when the agent died?
// Its row still says WORKING, but no executor runs it any more: nobody will ever finish it.
// So at start-up, every unfinished task becomes FAILED, and its webhook hears about it.
import { Role, TaskState } from "@a2a-js/sdk";
import { ServerCallContext, type PushNotificationSender } from "@a2a-js/sdk/server";
import type { Stores } from "./db.js";
import { message, stateName, status, textOf } from "./parts.js";

const UNFINISHED = ["TASK_STATE_SUBMITTED", "TASK_STATE_WORKING"];

export async function recover(stores: Stores, sender: PushNotificationSender) {
  if (!stores.db) return; // memory: after a restart there is nothing to recover
  const rows = await stores.db.selectFrom("tasks").select(["id", "owner", "tenant"]).where("status_state", "in", UNFINISHED).execute();
  for (const row of rows) {
    // The store shows a task only to its owner (the teammate's key, Lesson 8). So we act as that owner.
    const ctx = new ServerCallContext({ user: { isAuthenticated: true, userName: row.owner }, tenant: row.tenant });
    const task = (await stores.tasks.load(row.id, ctx))!;
    const was = textOf(task.status?.message?.parts) || stateName(task.status?.state);
    task.status = status(TaskState.TASK_STATE_FAILED,
      message(Role.ROLE_AGENT, `agent restarted mid-job. Was: ${was}. Ship again.`, { taskId: task.id, contextId: task.contextId }));
    await stores.tasks.save(task, ctx);
    console.error(`recover  [${task.id.slice(0, 6)}] ${row.owner}: was "${was}", now FAILED`);
    // The webhook from Lesson 14 is in SQLite too, so the bot still gets told.
    await sender.send({ payload: { $case: "statusUpdate", value: { taskId: task.id, contextId: task.contextId, status: task.status, metadata: undefined } } }, ctx, task);
  }
}
