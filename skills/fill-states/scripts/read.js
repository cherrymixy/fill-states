// 읽기 전용. 화면 하나에서 무드 파일에 쓸 값만 뽑아 마크다운으로 돌려준다.
const root = await figma.getNodeByIdAsync("NODE_ID");
if (!root) return "오류: 노드 없음";
if (!["FRAME", "COMPONENT", "INSTANCE"].includes(root.type)) return "오류: 화면 아님 (" + root.type + " " + root.name + ")";
let page = root; while (page.type !== "PAGE") page = page.parent;
await figma.setCurrentPageAsync(page);

// 목록: 세로로 쌓인 곳 중 높이와 구성이 같은 줄이 가장 많이 반복되는 곳
const sig = n => Math.round(n.height) + ":" + ("children" in n ? n.children.map(c => c.type).join() : "");
const best = root.findAll(n => n.layoutMode === "VERTICAL").map(f => {
  const g = {}; f.children.forEach(c => { if ("children" in c && c.visible) g[sig(c)] = (g[sig(c)] || 0) + 1; });
  return { f, g, max: Math.max(0, ...Object.values(g)) };
}).sort((a, b) => b.max - a.max)[0];
if (!best || best.max < 3) return "오류: 목록 못 찾음";
const list = best.f, from = list.children.findIndex(c => best.g[sig(c)] > 1), rows = list.children.slice(from);
const inRow = new Set(rows.flatMap(r => [r, ...("findAll" in r ? r.findAll(() => true) : [])].map(n => n.id)));

const all = root.findAll(n => n.visible), texts = all.filter(n => n.type === "TEXT");
const txt = n => (n.type === "TEXT" ? [n] : "findAllWithCriteria" in n ? n.findAllWithCriteria({ types: ["TEXT"] }) : []).map(t => t.characters.replace(/\n/g, " ")).join(" · ").slice(0, 90);
const line = n => n.id + (n.type === "TEXT" ? "" : " " + n.name) + (txt(n) ? ` "${txt(n)}"` : "");

// 목록을 감싼 단계마다 옆에 있는 덩어리 = 그대로 둘 후보
const near = [], far = []; let card = null;
for (let n = list; n !== root; n = n.parent) {
  for (const s of n.parent.children) if (s !== n && s.visible) (n === list ? near : far).push(s);
  if (!card && n !== list && n.cornerRadius) card = n;
}
const parts = near.flatMap(s => [s, ...("children" in s ? s.children : [])]);
const after = new Set(list.parent.children.slice(list.parent.children.indexOf(list) + 1).flatMap(s => [s, ...("findAll" in s ? s.findAll(() => true) : [])].map(n => n.id)));
const counts = texts.filter(t => !inRow.has(t.id) && !after.has(t.id) && /\d/.test(t.characters) && !/[년월일]\s*$|\d+월 \d+일|\d:\d|전 /.test(t.characters));

// 색: 화면에서 쓰인 횟수를 세고, 변수나 스타일 이름이 있으면 붙인다
const hex = p => "#" + [p.color.r, p.color.g, p.color.b].map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("") + (p.opacity < 1 ? ` ${Math.round(p.opacity * 100)}%` : "");
const use = { text: {}, fill: {}, stroke: {}, accent: {}, status: {} };
const sat = c => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b), low = c => Math.min(c.r, c.g, c.b);
const nameOf = async (n, k, p) => {
  const v = p.boundVariables?.color, st = n[k === "fills" ? "fillStyleId" : "strokeStyleId"];
  if (v) return (await figma.variables.getVariableByIdAsync(v.id))?.name;
  if (typeof st === "string" && st) return (await figma.getStyleByIdAsync(st))?.name;
};
for (const n of [root, ...all]) for (const k of ["fills", "strokes"]) {
  if (!Array.isArray(n[k])) continue;
  for (const p of n[k]) if (p.type === "SOLID" && p.visible !== false) {
    // 색이 뚜렷하면 목록 안은 상태 색, 밖은 포인트로 본다
    const kind = sat(p.color) > 0.25 ? (inRow.has(n.id) ? "status" : "accent") : n.type === "TEXT" ? "text" : k === "fills" ? "fill" : "stroke";
    const o = use[kind][hex(p)] ??= { n: 0, c: p.color, at: n };
    o.n++;
    if (!o.name) o.name = await nameOf(n, k, p);
  }
}
const grounds = [];
for (let n = list; n !== page; n = n.parent) {
  const p = Array.isArray(n.fills) && n.fills.find(f => f.type === "SOLID" && f.visible !== false);
  if (p) grounds.push(`${hex(p)} (${await nameOf(n, "fills", p) || "이름 없음"}, ${n.id} ${n.name})`);
}
const top = (o, max, ok = () => true) => Object.entries(o).filter(([, v]) => ok(v.c)).sort((a, b) => b[1].n - a[1].n).slice(0, max)
  .map(([h, v]) => `${h} (${v.name || "이름 없음"}, ${v.n}곳, 예: ${v.at.id} ${v.at.name.slice(0, 14)})`).join("\n  - ") || "없음";

const type = {};
for (const t of texts) for (const s of t.getStyledTextSegments(["fontName", "fontSize", "lineHeight", "textStyleId"])) {
  const lh = s.lineHeight.unit === "AUTO" ? "자동" : Math.round(s.lineHeight.value * 10) / 10 + (s.lineHeight.unit === "PERCENT" ? "%" : "px");
  const o = type[`${s.fontName.family} ${s.fontName.style} ${s.fontSize} / 줄높이 ${lh}`] ??= { n: 0, size: s.fontSize, at: t, id: s.textStyleId };
  o.n++;
}
const typeLines = [];
const bySize = Object.entries(type).sort((a, b) => b[1].size - a[1].size), byUse = [...bySize].sort((a, b) => b[1].n - a[1].n).slice(0, 6);
for (const [k, o] of bySize.filter((e, i) => i < 5 || byUse.includes(e)))
  typeLines.push(`${k} (${o.id ? (await figma.getStyleByIdAsync(o.id))?.name : "이름 없음"}, ${o.n}곳, 예: ${o.at.id} "${o.at.characters.slice(0, 12).replace(/\n/g, " ")}")`);

const tally = a => { const m = {}; a.forEach(v => m[v] = (m[v] || 0) + 1); return Object.entries(m).sort((x, y) => y[1] - x[1]).slice(0, 7).map(([v, n]) => `${v}(${n})`).join(", ") || "없음"; };
const auto = all.filter(n => n.layoutMode && n.layoutMode !== "NONE" && n.children.length > 1 && n.primaryAxisAlignItems !== "SPACE_BETWEEN" && n.itemSpacing > 0);
const out = all.filter(n => !inRow.has(n.id));
const buttons = out.filter(n => n.type !== "TEXT" && /버튼|button|btn|cta/i.test(n.name) && txt(n)).slice(0, 6);
const icons = out.filter(n => /icon|아이콘/i.test(n.name) && n.width <= 32 && "children" in n && !txt(n)).slice(0, 10);
const ul = a => a.length ? a.map(x => "  - " + (typeof x === "string" ? x : line(x))).join("\n") : "  - 없음";

return `# ${root.name}

- 원본: FILE_KEY / ${root.id} / 읽은 날짜 TODAY / ${root.width}×${root.height}

## 바뀔 곳
- 목록: ${list.id} ${list.name} (${from > 0 ? `앞의 ${from}개는 머리글이라 둠, ` : ""}줄 ${rows.length}개: ${rows[0].id} ~ ${rows[rows.length - 1].id})
- 대표 줄: ${rows.filter(r => best.g[sig(r)] === best.max).slice(0, 1).map(r => `${r.id} ${r.width}×${r.height}`)}
- 건수와 합계:
${ul(counts)}
- 목록 위아래:
${ul(parts)}

## 그대로 둘 곳
${ul(far).replace(/^  /gm, "")}

## 색
- 배경(목록부터 바깥으로): ${grounds.join(" → ") || "없음"}
- 글자:\n  - ${top(use.text, 5)}
- 포인트:\n  - ${top(use.accent, 4)}
- 목록 안 상태 색:\n  - ${top(use.status, 4)}
- 연한 회색(면):\n  - ${top(use.fill, 4, c => low(c) > 0.8 && low(c) < 1)}
- 선:\n  - ${top(use.stroke, 3, c => low(c) > 0.7 && low(c) < 1)}

## 글자
${ul(typeLines).replace(/^  /gm, "")}

## 간격과 모서리
- 세로 간격: ${tally(auto.filter(n => n.layoutMode === "VERTICAL").map(n => n.itemSpacing))}
- 가로 간격: ${tally(auto.filter(n => n.layoutMode === "HORIZONTAL").map(n => n.itemSpacing))}
- 모서리: ${tally(all.map(n => n.cornerRadius).filter(r => typeof r === "number" && r > 0))}

## 다시 쓸 요소
- 버튼:
${ul(buttons)}
- 아이콘: ${icons.map(i => `${i.id}(${txt(i.parent) || i.parent.name})`).join(", ") || "없음"}
- 카드: ${card ? `${card.id} ${card.name} 모서리 ${typeof card.cornerRadius === "number" ? card.cornerRadius : "모서리마다 다름"}` : "없음"}

## 말투
TONE
`;
