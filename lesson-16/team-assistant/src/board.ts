// board.ts: Lesson 16. A live board of the open issues, for a teammate's second screen.
// It only READS (client "standup", issues:read). It never asks "anything new?": issue-mcp tells it.
//   npm run board
import { ResourceListChangedNotificationSchema, ResourceUpdatedNotificationSchema } from "@modelcontextprotocol/sdk/types.js";
import { connectTracker } from "./tracker.js";

type Tracker = Awaited<ReturnType<typeof connectTracker>>;
const time = () => new Date().toTimeString().slice(0, 8);
const say = (line: string) => console.log(`${time()}  ${line}`);
let board = new Map<number, string>(); // what we showed last: id -> row
let first = true;

// Read issues://open and print only what is different from last time.
async function refresh(t: Tracker) {
  const [c] = (await t.mcp.readResource({ uri: "issues://open" })).contents;
  const rows = "text" in c && c.text ? c.text.split("\n") : [];
  const now = new Map(rows.map((r) => [Number(r.match(/^#(\d+)/)![1]), r]));
  if (first) {
    say(`${now.size} open:`);
    for (const r of now.values()) console.log(`          ${r}`);
    first = false;
  } else {
    let same = true;
    for (const [id, r] of now) {
      if (!board.has(id)) { say(`+ ${r}`); same = false; }
      else if (board.get(id) !== r) { say(`~ ${r}`); same = false; }
    }
    for (const id of board.keys()) {
      if (now.has(id)) continue;
      const i = await t.issue(id); // not open any more: closed, or gone?
      say(`- #${id} ${i ? i.status : "deleted"}`);
      same = false;
    }
    if (same) say("  (no change)");
  }
  board = now;
}

async function connect() {
  const t = await connectTracker("standup", "issues:read", process.env.STANDUP_SECRET);
  // issue-mcp's message has only the address. We read it again ourselves, with our own token and scope.
  t.mcp.setNotificationHandler(ResourceUpdatedNotificationSchema, async (n) => {
    say(`<- resources/updated ${n.params.uri}`);
    await refresh(t);
  });
  t.mcp.setNotificationHandler(ResourceListChangedNotificationSchema, async () => say("<- resources/list_changed"));
  // Subscribe FIRST, then read. Read first, and a change in between would be lost.
  await t.mcp.subscribeResource({ uri: "issues://open" });
  say(first ? "subscribed: issues://open" : "new session, subscribed again. Anything missed?");
  await refresh(t);
  return t;
}

// issue-mcp restarted? Its sessions (and our subscription) are gone. Make a new session and subscribe again.
let current: Tracker | undefined;
process.on("SIGINT", async () => { await current?.close(); process.exit(0); }); // Ctrl+C: end the session, no leftovers

async function run() {
  for (;;) {
    try {
      const t = (current = await connect());
      await new Promise<void>((done) => {
        t.mcp.onerror = (e) => { if (/reconnect|disconnected/i.test(e.message)) done(); };
      });
      say("issue-mcp gone: new session...");
      await t.mcp.close().catch(() => {});
    } catch {
      await new Promise((r) => setTimeout(r, 2000)); // not up yet: try again soon
    }
  }
}
await run();
