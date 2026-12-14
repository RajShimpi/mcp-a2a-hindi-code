// new-client.ts: the team lead registers an app and decides the most it may ever do.
//   npm run new-client -- standup issues:read
//   npm run new-client -- team-assistant issues:read issues:write
import { newClient } from "./clients.js";

const [id, ...scopes] = process.argv.slice(2);
if (!id || !scopes.length) {
  console.error("usage: npm run new-client -- <id> <scope> [scope...]");
  process.exit(1);
}
console.log(`${id}  (${scopes.join(" ")})`);
console.log(newClient(id, scopes));
