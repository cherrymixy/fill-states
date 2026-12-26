import assert from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const row = (id, output) => JSON.stringify({
  type: "assistant",
  message: { id, model: "m", content: "비밀", usage: { input_tokens: 1, cache_creation_input_tokens: 10, cache_read_input_tokens: 100, output_tokens: output } },
});

test("중복 ID는 한 번만, 하위 에이전트는 포함, 대화는 숨김", () => {
  const dir = mkdtempSync(join(tmpdir(), "tokens-"));
  mkdirSync(join(dir, "s/subagents"), { recursive: true });
  writeFileSync(join(dir, "s.jsonl"), [row("a", 5), row("a", 7), row("b", 3)].join("\n"));
  writeFileSync(join(dir, "s/subagents/x.jsonl"), row("c", 2));
  const out = execFileSync("node", [join(import.meta.dirname, "count-tokens.mjs"), join(dir, "s.jsonl")], { encoding: "utf8" });
  assert.match(out, /출력: 12\n합계: 345/);
  assert.doesNotMatch(out, /비밀/);
});
