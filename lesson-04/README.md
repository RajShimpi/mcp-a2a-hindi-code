# Lesson 4: resources and prompts

> **Hinglish summary:** Tools ko AI khud chunta hai, par resources aur prompts aap chunte ho. Is lesson mein `issue-mcp` ne open issues ko ek resource (`issues://open`) ki tarah diya, har issue ka apna address bana (`issues://{id}`, ek template se), aur ek `triage` prompt bana jo Claude Code mein slash command hai. `calls.log` mein dekha: `@` resource aur triage prompt, dono mein ek bhi tool call nahi hua.

This folder continues the Lesson 3 project. Tested with `@modelcontextprotocol/sdk` 1.32.2, zod 4.6.7 and Claude Code 2.1.

```bash
cd issue-mcp
npm install
npm run build
npm run try            # a host without an AI: list and read resources, get the prompt
cat calls.log
claude -p "@issues:issues://4 Ye issue kya hai, aur iski priority kya honi chahiye? Do line mein, plain text mein jawab do." --mcp-config .mcp.json --allowedTools "mcp__issues"
claude -p "/mcp__issues__triage 2" --mcp-config .mcp.json --allowedTools "mcp__issues"
cat calls.log
```

## Who picks what

| | Tool | Resource | Prompt |
|---|---|---|---|
| What it is | an action | data to read, at an address | a ready-made task |
| Who picks it | the AI | the host or you | you |
| MCP method | `tools/call` | `resources/read` | `prompts/get` |
| In Claude Code | the AI calls it | `@issues:issues://4` | `/mcp__issues__triage 2` |

## What changed

- `src/server.ts`
  - Exercise answer from Lesson 3: the `create_issue` description now says "any security bug" is P0. No code, just the description.
  - Seven sample issues, three of them untriaged (`priority: null`). Still in memory: Lesson 5 saves them to a file.
  - `registerResource("open-issues", "issues://open", ...)`: every open issue, one per line.
  - `registerResource("issue", new ResourceTemplate("issues://{id}", { list }), ...)`: one address pattern for every issue. `list` tells the host which addresses exist, so it can offer them in a menu. The handler gets `id` from the address.
  - `registerPrompt("triage", ...)` with one argument, `max` (prompt arguments are always strings). It returns one user message with the priority rules, the steps, "do not create or change any issue", and the open issues inside the prompt text.
  - `calls.log` now records tools, resource reads and prompts.
- `src/try.ts` now tests resources and prompts: `listResources`, `listResourceTemplates`, `readResource`, `listPrompts`, `getPrompt`.
- `src/wire.ts` from Lesson 2 is still here.

## What we saw (Claude Code)

`calls.log` after the `@` mention: `resource {"uri":"issues://4"}`. After the slash command: `prompt triage {"max":"2"}`. Zero tool calls in both. The AI suggested P0 for issue #4 (security) from the rules in the prompt. Its wording will differ on your machine: the model writes it.

## Production tip

Resource text goes straight into the AI's context. Keep passwords, tokens and personal data out of resources, and split big data into small resources (like `issues://{id}`) or pages.

## Exercise

Add a resource `issues://closed` and a prompt `release_notes` that asks for short release notes from the closed issues. Run it in Claude Code as `/mcp__issues__release_notes` and check `calls.log`.
