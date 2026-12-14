import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { appendFileSync } from "node:fs";
import { z } from "zod";

// One issue in our team's tracker.
type Issue = { id: number; title: string; priority: "P0" | "P1" | "P2" | "P3"; status: "open" | "closed" };

const issues: Issue[] = [];
let nextId = 1;

// Write every tool call to calls.log (next to package.json), so we can see what the AI really sent.
const logCall = (tool: string, args: object) =>
  appendFileSync(new URL("../calls.log", import.meta.url), `${tool} ${JSON.stringify(args)}\n`);

const server = new McpServer({ name: "issue-mcp", version: "1.1.0" });

// The description is the AI's only guide: say WHAT the tool does and WHEN to use it.
server.registerTool(
  "create_issue",
  {
    description:
      "Create a new issue in the team tracker. Call list_issues first to avoid duplicates. " +
      "Choose priority by impact: P0 = users blocked or data loss, P1 = a main feature broken, " +
      "P2 = minor bug, P3 = cosmetic (typos, colors).",
    inputSchema: {
      title: z.string().describe("Short summary of the problem, under 60 characters"),
      priority: z.enum(["P0", "P1", "P2", "P3"]).describe("See the rules in the tool description"),
    },
  },
  async ({ title, priority }) => {
    logCall("create_issue", { title, priority });
    const issue: Issue = { id: nextId++, title, priority, status: "open" };
    issues.push(issue);
    return { content: [{ type: "text", text: `Created #${issue.id} [${priority}] ${title}` }] };
  }
);

server.registerTool(
  "list_issues",
  {
    description: "List issues in the tracker, most urgent first. Use it to check what already exists.",
    inputSchema: { status: z.enum(["open", "closed"]).optional().describe("Leave empty for all issues") },
  },
  async ({ status }) => {
    logCall("list_issues", { status });
    const rows = issues
      .filter((i) => !status || i.status === status)
      .sort((a, b) => a.priority.localeCompare(b.priority))
      .map((i) => `#${i.id} [${i.priority}] ${i.title} (${i.status})`);
    return { content: [{ type: "text", text: rows.join("\n") || "No issues." }] };
  }
);

// stdio: never console.log here (stdout carries the messages). Use console.error.
await server.connect(new StdioServerTransport());
console.error("issue-mcp ready on stdio");
