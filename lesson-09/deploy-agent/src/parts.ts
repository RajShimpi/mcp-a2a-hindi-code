// parts.ts: small builders for A2A objects.
// The A2A SDK (v1.x) uses protobuf-style objects where every field is present; these hide that noise.
import { randomUUID } from "node:crypto";
import { Role, TaskState } from "@a2a-js/sdk";
import type { Message, Part, TaskStatus } from "@a2a-js/sdk";

export const textPart = (value: string): Part => ({
  content: { $case: "text", value }, metadata: undefined, filename: "", mediaType: "text/plain",
});

export const message = (role: Role, text: string, ids: { taskId?: string; contextId?: string } = {}): Message => ({
  messageId: randomUUID(), contextId: ids.contextId ?? "", taskId: ids.taskId ?? "",
  role, parts: [textPart(text)], metadata: undefined, extensions: [], referenceTaskIds: [],
});

export const status = (state: TaskState, msg?: Message): TaskStatus => ({
  state, message: msg, timestamp: new Date().toISOString(),
});

// All the text in a message (or artifact) parts, joined.
export const textOf = (parts: Part[] = []) =>
  parts.map((p) => (p.content?.$case === "text" ? p.content.value : "")).join(" ").trim();

// "TASK_STATE_WORKING" -> "WORKING"
export const stateName = (s?: TaskState) => TaskState[s ?? 0].replace("TASK_STATE_", "");
