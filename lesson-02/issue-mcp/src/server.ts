import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// One issue in our team's tracker.
type Issue = { id: number; title: string; priority: "P0" | "P1" | "P2" | "P3"; status: "open" | "closed" };

const issues: Issue[] = [];
let nextId = 1;

const server = new McpServer({ name: "issue-mcp", version: "1.0.0" });

// Tool 1: file a new issue. The AI reads the description and the input schema.
server.registerTool(
  "create_issue",
  {
    description: "Create a new issue in the team tracker",
    inputSchema: {
      title: z.string().describe("Short summary of the problem"),
      priority: z.enum(["P0", "P1", "P2", "P3"]).describe("P0 = drop everything, P3 = someday"),
    },
  },
  async ({ title, priority }) => {
    const issue: Issue = { id: nextId++, title, priority, status: "open" };
    issues.push(issue);
    return { content: [{ type: "text", text: `Created #${issue.id} [${priority}] ${title}` }] };
  }
);

// Tool 2: show issues, optionally only open or closed ones.
server.registerTool(
  "list_issues",
  {
    description: "List issues in the tracker, most urgent first",
    inputSchema: { status: z.enum(["open", "closed"]).optional() },
  },
  async ({ status }) => {
    const rows = issues
      .filter((i) => !status || i.status === status)
      .sort((a, b) => a.priority.localeCompare(b.priority))
      .map((i) => `#${i.id} [${i.priority}] ${i.title} (${i.status})`);
    return { content: [{ type: "text", text: rows.join("\n") || "No issues." }] };
  }
);

// stdio: the host starts this program and talks over stdin/stdout,
// so never console.log here (that would corrupt the messages). Use console.error.
await server.connect(new StdioServerTransport());
console.error("issue-mcp ready on stdio");
