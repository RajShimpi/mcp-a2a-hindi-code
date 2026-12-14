// llm.ts: ask Claude for an answer in an exact JSON shape.
// It runs Claude Code headless (`claude -p`), so no API key is needed on a machine where `claude` is signed in.
// In production you would call the Claude API with an API key instead; the idea stays the same.
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export async function askClaude<T>(system: string, prompt: string, schema: object): Promise<T> {
  const { stdout } = await run("claude", [
    "-p", prompt,
    "--system-prompt", system,
    "--json-schema", JSON.stringify(schema), // the answer MUST match this shape
    "--output-format", "json",
    "--tools", "",                           // no tools: the model can only answer, it cannot act
    "--strict-mcp-config",                   // and no MCP servers either
    "--no-session-persistence",
  ], { maxBuffer: 1 << 20, timeout: 120_000 });
  const out = JSON.parse(stdout);
  if (out.is_error || !out.structured_output) throw new Error(`claude failed: ${out.result ?? "no answer"}`);
  return out.structured_output as T;
}

// Lesson 13: a plain-text answer. Used for sampling, when an MCP server borrows our LLM.
export async function askText(system: string, prompt: string): Promise<string> {
  const { stdout } = await run("claude", [
    "-p", prompt,
    "--system-prompt", system,
    "--output-format", "json",
    "--tools", "",
    "--strict-mcp-config",
    "--no-session-persistence",
  ], { maxBuffer: 1 << 20, timeout: 120_000 });
  const out = JSON.parse(stdout);
  if (out.is_error) throw new Error(`claude failed: ${out.result ?? "no answer"}`);
  return String(out.result).trim();
}
