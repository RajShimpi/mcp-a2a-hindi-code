# MCP & A2A Course in Hindi: lesson code

Code for the Hindi **MCP & A2A** course on the Agents From Zero YouTube channel. Through the whole course we build one project: a **dev team helper**, made of an issue tracker MCP server (`issue-mcp`) and a build/deploy A2A agent (`deploy-agent`). Each lesson folder holds exactly the code typed and run in that video.

> **Hinglish:** Is repo mein Hindi course ke har lesson ka code hai. Har folder mein wahi code hai jo video mein likha aur chalaya gaya.

| Lesson | Video topic | Folder |
|---|---|---|
| 1 | MCP aur A2A kya hai: the problem, both protocols on a whiteboard, and a first `issue-mcp` server | [lesson-01](lesson-01) |
| 2 | MCP detail mein: JSON-RPC messages, the handshake, a client with no SDK, tool vs protocol errors | [lesson-02](lesson-02) |
| 3 | issue-mcp with a real AI host (Claude Code): tool descriptions, `.mcp.json`, a call log, permissions | [lesson-03](lesson-03) |
| 4 | Resources and prompts: `issues://open`, a template `issues://{id}`, a `triage` prompt, `@` and `/` in Claude Code | [lesson-04](lesson-04) |
| 5 | Make it real: issues saved to a file, `assign` and `close`, one tracker with stdio and Streamable HTTP | [lesson-05](lesson-05) |
| 6 | The first A2A agent: `deploy-agent`, the Agent Card, tasks and their states, `returnImmediately` and polling | [lesson-06](lesson-06) |
| 7 | MCP + A2A together: a `team-assistant` reads an issue over MCP, deploys over A2A, then closes the issue or files a new one | [lesson-07](lesson-07) |
| 8 | A2A authentication: one API key per teammate (only the hash is stored), 401 vs REJECTED, roles, the Agent Card stays public | [lesson-08](lesson-08) |
| 9 | A2A streaming: a live deploy log (each line an artifact chunk), `sendMessageStream`, reconnect with `resubscribeTask`, 6 requests vs 1 | [lesson-09](lesson-09) |
| 10 | Security and prompt injection: an order hidden in an issue body, an auto-triage bot, `guard.ts` (rules in code, an allowlist, a human for anything odd) | [lesson-10](lesson-10) |
| 11 | A real LLM: Claude (`claude -p`, no tools, `--json-schema`) sets priority and the next step for each new issue; the guard still checks it | [lesson-11](lesson-11) |
| 12 | OAuth for issue-mcp: a separate auth-server hands out short-lived JWTs (`client_credentials`); issue-mcp checks them and the `issues:read` / `issues:write` scopes (401 vs 403) | [lesson-12](lesson-12) |
| 13 | The server asks the client: roots (`find_todos` reads only the folders the client gives), sampling (`standup_summary` borrows the client's Claude), elicitation (closing a P0 asks a human) | [lesson-13](lesson-13) |
| 14 | A2A push notifications: `ship --push` exits at once, deploy-agent POSTs each change to the team bot's webhook (allowlisted host, one Bearer token per job), and the bot closes the issue; `catch-up` for missed pushes | [lesson-14](lesson-14) |
| 15 | A2A tasks in SQLite: the SDK's `DatabaseTaskStore` and `DatabasePushNotificationStore` (Kysely + better-sqlite3), `a2a-db upgrade` migrations, `npm run tasks` (ListTasks), and start-up recovery of jobs cut off by a crash | [lesson-15](lesson-15) |
| 16 | MCP live updates: sessions on the HTTP door (POST, GET stream, DELETE), `resources/subscribe`, `live.ts` notices any change to `data/issues.json`, notifications carry only the URI, and a read-only live board (`npm run board`) that subscribes again after a restart | [lesson-16](lesson-16) |

The course is complete: 16 lessons.

Requirements: Node.js 20 or newer.
