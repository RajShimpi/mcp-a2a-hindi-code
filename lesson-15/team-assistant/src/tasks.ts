// tasks.ts: Lesson 15. Which tasks does deploy-agent still remember?
//   npm run tasks
// A2A ListTasks: the agent answers from its task store. Memory forgets on restart; SQLite does not.
import { connectDeployer } from "./deployer.js";
import { stateName, textOf } from "./parts.js";

const deployer = await connectDeployer();
const { tasks } = await deployer.list();
if (tasks.length === 0) console.log("deploy-agent knows no tasks");
for (const t of tasks) {
  const ask = textOf(t.history[0]?.parts);
  const report = textOf(t.artifacts.find((a) => a.artifactId === "report")?.parts);
  const why = textOf(t.status?.message?.parts);
  console.log(`${t.id.slice(0, 6)}  ${stateName(t.status?.state).padEnd(9)}  "${ask}"`);
  if (report || why) console.log(`        ${report || why}`);
}
