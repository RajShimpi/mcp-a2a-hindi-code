// new-key.ts: the team lead makes a key for a teammate.
//   npm run new-key -- asha deployer
import { newKey, type Role } from "./keys.js";

const [name, role] = process.argv.slice(2);
if (!name || (role !== "builder" && role !== "deployer")) {
  console.error("usage: npm run new-key -- <name> <builder|deployer>");
  process.exit(1);
}
console.log(newKey(name, role as Role));
