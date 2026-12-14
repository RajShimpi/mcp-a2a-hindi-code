import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { appendFileSync } from "node:fs";
import { z } from "zod";

// One issue in our team's tracker. priority is null until someone triages it.
type Priority = "P0" | "P1" | "P2" | "P3";
type Issue = { id: number; title: string; priority: Priority | null; status: "open" | "closed"; body: string };

// Sample data, so the resources have something to show. Still in memory: lesson 5 saves it to a file.
const issues: Issue[] = [
  { id: 1, title: "Login page crashes on Safari", priority: "P0", status: "open", body: "Safari 18, every user." },
  { id: 2, title: "Checkout page takes 8 seconds", priority: "P1", status: "open", body: "Started after Monday's deploy." },
  { id: 3, title: "Spelling mistake in footer", priority: "P3", status: "open", body: "'Contcat us' should be 'Contact us'." },
  { id: 4, title: "Password reset email goes to wrong user", priority: null, status: "open", body: "User A asked, user B got the link." },
  { id: 5, title: "Search finds nothing for Hindi text", priority: null, status: "open", body: "English search works." },
  { id: 6, title: "Dark mode button color is off", priority: null, status: "open", body: "Grey on grey, hard to read." },
  { id: 7, title: "CSV export skips last row", priority: "P2", status: "closed", body: "Fixed in v2.3." },
];
let nextId = issues.length + 1;

// Write every call to calls.log (next to package.json), so we can see what the host really asked for.
const log = (what: string, args: object = {}) =>
  appendFileSync(new URL("../calls.log", import.meta.url), `${what} ${JSON.stringify(args)}\n`);

const row = (i: Issue) => `#${i.id} [${i.priority ?? "untriaged"}] ${i.title} (${i.status})`;
const openIssues = () => issues.filter((i) => i.status === "open").map(row).join("\n");

const server = new McpServer({ name: "issue-mcp", version: "1.2.0" });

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
      priority: z.enum(["P0", "P1", "P2", "P3"]).describe("See the rules in the tool description"),
    },
  },
  async ({ title, priority }) => {
    log("tool create_issue", { title, priority });
    const issue: Issue = { id: nextId++, title, priority, status: "open", body: "" };
    issues.push(issue);
    return { content: [{ type: "text", text: `Created ${row(issue)}` }] };
  }
);

server.registerTool(
  "list_issues",
  {
    description: "List issues in the tracker. Use it to check what already exists.",
    inputSchema: { status: z.enum(["open", "closed"]).optional().describe("Leave empty for all issues") },
  },
  async ({ status }) => {
    log("tool list_issues", { status });
    const rows = issues.filter((i) => !status || i.status === status).map(row);
    return { content: [{ type: "text", text: rows.join("\n") || "No issues." }] };
  }
);

// ---- Resources: data with an address. The host (or you) picks what to read ----
server.registerResource(
  "open-issues",
  "issues://open",
  { title: "Open issues", description: "Every open issue, one per line", mimeType: "text/plain" },
  async (uri) => {
    log("resource", { uri: uri.href });
    return { contents: [{ uri: uri.href, mimeType: "text/plain", text: openIssues() }] };
  }
);

// A template: one address pattern, many resources. {id} is filled in by the host.
server.registerResource(
  "issue",
  new ResourceTemplate("issues://{id}", {
    // list tells the host which concrete addresses exist, so it can offer them in a menu.
    list: async () => ({
      resources: issues.map((i) => ({ uri: `issues://${i.id}`, name: `#${i.id} ${i.title}` })),
    }),
  }),
  { title: "One issue", description: "Full details of one issue", mimeType: "application/json" },
  async (uri, { id }) => {
    log("resource", { uri: uri.href });
    const issue = issues.find((i) => i.id === Number(id));
    if (!issue) throw new Error(`No issue #${id}`);
    return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(issue, null, 2) }] };
  }
);

// ---- Prompts: a ready-made task that the USER picks (in Claude Code: a slash command) ----
server.registerPrompt(
  "triage",
  {
    title: "Triage open issues",
    description: "Suggest a priority for untriaged issues and pick what to fix this week",
    argsSchema: { max: z.string().optional().describe("How many issues to pick for this week (default 3)") },
  },
  ({ max }) => {
    log("prompt triage", { max });
    return {
      messages: [
        {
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
        },
      ],
    };
  }
);

// stdio: never console.log here (stdout carries the messages). Use console.error.
await server.connect(new StdioServerTransport());
console.error("issue-mcp ready on stdio");
