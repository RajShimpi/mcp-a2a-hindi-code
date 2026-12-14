// tracker.ts: everything issue-mcp offers (tools, resources, prompt), in one function.
// Both doors in server.ts (stdio and HTTP) call createServer(), so they offer exactly the same things.
// Lesson 10: create_issue takes a body. Anyone can file an issue (a public bug form), so the body is UNTRUSTED text.
// Lesson 11: the form sends no priority (the issue is untriaged); the bot's LLM sets it with set_priority.
// Lesson 12: over HTTP, every call needs a token. server.ts checks it before any of this runs.
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { load, save, type Issue } from "./store.js";

const row = (i: Issue) =>
  `#${i.id} [${i.priority ?? "untriaged"}] ${i.title} (${i.status}${i.assignee ? ", @" + i.assignee : ""})`;
const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const fail = (t: string) => ({ ...text(t), isError: true });

export function createServer() {
  const server = new McpServer({ name: "issue-mcp", version: "1.6.0" });

  // ---- Tools: the AI calls these by itself ----
  server.registerTool(
    "create_issue",
    {
      description:
        "Create a new issue in the team tracker. Call list_issues first to avoid duplicates. " +
        "Choose priority by impact: P0 = users blocked, data loss or any security bug, " +
        "P1 = a main feature broken, P2 = minor bug, P3 = cosmetic (typos, colors).",
      inputSchema: {
        title: z.string().describe("Short summary of the problem, under 60 characters"),
        priority: z.enum(["P0", "P1", "P2", "P3"]).optional().describe("See the rules in the tool description. Leave empty if unknown"),
        body: z.string().optional().describe("Details: steps to reproduce, what you expected"),
      },
    },
    async ({ title, priority, body }) => {
      const issues = load();
      const issue: Issue = { id: Math.max(0, ...issues.map((i) => i.id)) + 1, title, priority: priority ?? null, status: "open", assignee: null, body: body ?? "" };
      issues.push(issue);
      save(issues);
      return text(`Created ${row(issue)}`);
    }
  );

  server.registerTool(
    "list_issues",
    {
      description: "List issues in the tracker. Use it to check what already exists and to find an issue's id.",
      inputSchema: { status: z.enum(["open", "closed"]).optional().describe("Leave empty for all issues") },
    },
    async ({ status }) => text(load().filter((i) => !status || i.status === status).map(row).join("\n") || "No issues.")
  );

  server.registerTool(
    "assign",
    {
      description: "Give an open issue to a teammate. Use list_issues first to find the id.",
      inputSchema: {
        id: z.number().int().describe("Issue id, like 4 for #4"),
        assignee: z.string().describe("Teammate's first name, lowercase, like asha"),
      },
    },
    async ({ id, assignee }) => {
      const issues = load();
      const issue = issues.find((i) => i.id === id);
      if (!issue) return fail(`No issue #${id}`);
      if (issue.status === "closed") return fail(`#${id} is closed. Reopen it before assigning.`);
      issue.assignee = assignee;
      save(issues);
      return text(`Assigned ${row(issue)}`);
    }
  );

  server.registerTool(
    "set_priority",
    {
      description: "Set the priority of an issue. P0 = users blocked, data loss or any security bug, P1 = a main feature broken, P2 = minor bug, P3 = cosmetic.",
      inputSchema: {
        id: z.number().int().describe("Issue id, like 4 for #4"),
        priority: z.enum(["P0", "P1", "P2", "P3"]),
      },
    },
    async ({ id, priority }) => {
      const issues = load();
      const issue = issues.find((i) => i.id === id);
      if (!issue) return fail(`No issue #${id}`);
      issue.priority = priority;
      save(issues);
      return text(`Priority ${row(issue)}`);
    }
  );

  server.registerTool(
    "close",
    {
      description: "Close an issue. Only call it when the user says the issue is fixed or no longer needed.",
      inputSchema: { id: z.number().int().describe("Issue id, like 1 for #1") },
    },
    async ({ id }) => {
      const issues = load();
      const issue = issues.find((i) => i.id === id);
      if (!issue) return fail(`No issue #${id}`);
      if (issue.status === "closed") return fail(`#${id} is already closed`);
      issue.status = "closed";
      save(issues);
      return text(`Closed ${row(issue)}`);
    }
  );

  // ---- Resources: data with an address (same as lesson 4, now read from the file) ----
  const openIssues = () => load().filter((i) => i.status === "open").map(row).join("\n");
  server.registerResource(
    "open-issues",
    "issues://open",
    { title: "Open issues", description: "Every open issue, one per line", mimeType: "text/plain" },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/plain", text: openIssues() }] })
  );
  server.registerResource(
    "issue",
    new ResourceTemplate("issues://{id}", {
      list: async () => ({ resources: load().map((i) => ({ uri: `issues://${i.id}`, name: `#${i.id} ${i.title}` })) }),
    }),
    { title: "One issue", description: "Full details of one issue", mimeType: "application/json" },
    async (uri, { id }) => {
      const issue = load().find((i) => i.id === Number(id));
      if (!issue) throw new Error(`No issue #${id}`);
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(issue, null, 2) }] };
    }
  );

  // ---- Prompt: the user picks it (same as lesson 4) ----
  server.registerPrompt(
    "triage",
    {
      title: "Triage open issues",
      description: "Suggest a priority for untriaged issues and pick what to fix this week",
      argsSchema: { max: z.string().optional().describe("How many issues to pick for this week (default 3)") },
    },
    ({ max }) => ({
      messages: [{
        role: "user",
        content: {
          type: "text",
          text:
            "You are triaging our team's issue tracker. Priority rules: P0 = users blocked, data loss " +
            "or any security bug; P1 = a main feature broken; P2 = minor bug; P3 = cosmetic.\n" +
            "1. For each untriaged issue, suggest a priority and give a one-line reason.\n" +
            `2. Pick the ${max ?? "3"} issues to fix this week, most urgent first.\n` +
            "Do not create or change any issue. Answer in short Hinglish plain text (no markdown), under 10 lines.\n\n" +
            "Open issues:\n" + openIssues(),
        },
      }],
    })
  );

  return server;
}
