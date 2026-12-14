// standup.ts: a small helper for the daily standup. It only READS.
// Its client "standup" was registered with issues:read and nothing more.
//   npm run standup            list the open issues
//   npm run standup -- close 2 try to close one (it must fail)
import { connectTracker } from "./tracker.js";

const [cmd, id] = process.argv.slice(2);
const tracker = await connectTracker("standup", "issues:read", process.env.STANDUP_SECRET);

if (cmd !== "close") {
  console.log((await tracker.call("list_issues", { status: "open" })).text);
} else {
  try {
    console.log((await tracker.call("close", { id: Number(id) })).text);
  } catch (e) {
    console.log(`[MCP] not allowed: ${(e as Error).message}`);
  }
}
await tracker.close();
