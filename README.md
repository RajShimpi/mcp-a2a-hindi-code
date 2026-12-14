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

More lessons are added as the videos come out.

Requirements: Node.js 20 or newer.
