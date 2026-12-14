// report.ts: the PUBLIC bug form. Anyone can file an issue, and type anything into it.
//   npm run report -- "title" "body"
import { connectTracker } from "./tracker.js";

const [title, body = ""] = process.argv.slice(2);
const tracker = await connectTracker();
console.log((await tracker.call("create_issue", { title, priority: "P2", body })).text);
await tracker.close();
