// 사용법: node benchmark/count-tokens.mjs <세션 기록.jsonl>
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error("사용법: node benchmark/count-tokens.mjs <세션 기록.jsonl>");
  process.exit(1);
}

// 하위 에이전트의 기록은 세션 이름과 같은 폴더에 따로 저장된다.
const subDir = join(file.replace(/\.jsonl$/, ""), "subagents");
const subFiles = existsSync(subDir)
  ? readdirSync(subDir, { recursive: true }).filter((f) => f.endsWith(".jsonl")).map((f) => join(subDir, f))
  : [];

const messages = new Map();
const times = [];
let skipped = 0;
for (const path of [file, ...subFiles]) {
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line.trim()) continue;
    let row;
    try { row = JSON.parse(line); } catch { skipped++; continue; }
    if (row.timestamp && (row.type === "user" || row.type === "assistant")) times.push(Date.parse(row.timestamp));
    // 같은 ID는 마지막 기록이 최종 값이다.
    if (row.type === "assistant" && row.message?.id && row.message.usage) messages.set(row.message.id, row.message);
  }
}

const sum = (key) => [...messages.values()].reduce((n, m) => n + (m.usage[key] ?? 0), 0);
const tokens = {
  입력: sum("input_tokens"),
  "캐시 쓰기": sum("cache_creation_input_tokens"),
  "캐시 읽기": sum("cache_read_input_tokens"),
  출력: sum("output_tokens"),
};
tokens.합계 = Object.values(tokens).reduce((a, b) => a + b, 0);

console.log(`모델: ${[...new Set([...messages.values()].map((m) => m.model))].join(", ")}`);
console.log(`응답 수: ${messages.size} (하위 에이전트 파일 ${subFiles.length}개 포함)`);
if (times.length) {
  const [start, end] = times.reduce(([a, b], t) => [Math.min(a, t), Math.max(b, t)], [Infinity, -Infinity]);
  console.log(`걸린 시간: ${Math.round((end - start) / 1000)}초`);
}
for (const [name, n] of Object.entries(tokens)) console.log(`${name}: ${n.toLocaleString("en-US")}`);
if (skipped) console.error(`주의: 읽지 못한 줄 ${skipped}개는 합계에서 빠졌어요.`);
