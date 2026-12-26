// 읽기 전용. 페이지의 화면을 훑어 기본 화면과 딸린 화면으로 묶고, 화면마다 있는 요소를 화면 지도로 돌려준다.
const TARGET = "NODE_ID", FILE_KEY = "FILE_KEY", TODAY = "YYYY-MM-DD";
const node = TARGET ? await figma.getNodeByIdAsync(TARGET) : figma.root.children[0];
if (!node) return "오류: 노드 없음";
let page = node; while (page.type !== "PAGE") page = page.parent;
await figma.setCurrentPageAsync(page);
const tops = page.children.flatMap(n => n.type === "SECTION" ? n.children : [n]).filter(n => n.type === "FRAME" && n.visible);
const S = tops.filter(n => n.width >= 320 && n.height >= 480), small = tops.length - S.length;
if (!S.length) return "오류: 화면 없음";

const seen = p => Array.isArray(p) ? p.filter(q => q.visible !== false) : [];
const lum = c => 0.21 * c.r + 0.72 * c.g + 0.07 * c.b, bg = n => seen(n.fills).find(p => p.type === "SOLID");
const dark = S.map(s => { const b = bg(s); return !!b && lum(b.color) < 0.3; });
const kids = n => "children" in n ? n.children.filter(c => c.visible) : [];
const nodes = S.map(s => { const o = [], walk = n => { for (const c of kids(n)) { o.push(c); walk(c); } }; walk(s); return o; });
const one = t => t.characters.replace(/\s+/g, " ").trim(), texts = n => n.type === "TEXT" ? [n] : "findAllWithCriteria" in n ? n.findAllWithCriteria({ types: ["TEXT"] }).filter(t => t.visible && t.characters.trim()) : [];

// 화면끼리 겹치는 정도: 레이어 이름과 글자를 비교하되 여러 화면에 흔한 것은 가볍게 센다
const plainName = /^(frame|group|vector|rectangle|ellipse|line|union|icon|image|text)?[\s\d]*$/i;
const feat = nodes.map(ns => new Set(ns.map(n => n.type === "TEXT" ? "t:" + one(n).slice(0, 40) : plainName.test(n.name) ? "" : "n:" + n.name).filter(Boolean)));
const df = {}; feat.forEach(f => f.forEach(k => { df[k] = (df[k] || 0) + 1; }));
const w = k => Math.log(S.length / df[k]) + 0.01, total = feat.map(f => [...f].reduce((a, k) => a + w(k), 0) || 1);
const cov = S.map((_, a) => S.map((_, b) => { let x = 0; feat[a].forEach(k => { if (feat[b].has(k)) x += w(k); }); return x / total[b]; })); // cov[a][b]: b가 a 안에 얼마나 들어 있나

// 이름 경로. 거의 모든 화면에 붙은 첫 마디는 파일 이름이라 뺀다
let path = S.map(s => s.name.split("/").map(x => x.trim()));
const first = path.map(p => p[0]), common = first.find(f => first.filter(x => x === f).length > S.length * 0.6);
if (common && S.length > 2) path = path.map(p => p[0] === common ? p.slice(1) : p);

const root = S.map((_, i) => i), find = i => root[i] === i ? i : root[i] = find(root[i]), join = (a, b) => { root[find(a)] = find(b); };
S.forEach((_, a) => S.forEach((_, b) => { if (a < b && dark[a] === dark[b] && Math.max(cov[a][b], cov[b][a]) >= 0.65 && Math.min(cov[a][b], cov[b][a]) >= 0.4) join(a, b); }));
S.forEach((_, a) => S.forEach((_, b) => { if (a < b && !dark[a] && !dark[b] && path[a][0] && path[a][0] === path[b][0]) join(a, b); }));
// 어두운 화면은 가장 닮은 밝은 화면의 묶음에 넣는다
S.forEach((_, a) => { if (!dark[a]) return; const b = S.map((_, i) => i).filter(i => !dark[i]).sort((x, y) => cov[y][a] + cov[a][y] - cov[x][a] - cov[a][x])[0]; if (b !== undefined && Math.max(cov[a][b], cov[b][a]) >= 0.65) join(a, b); });

const boxy = n => "children" in n && (seen(n.fills).length || seen(n.strokes).length) && n.cornerRadius && n.height >= 24 && n.height <= 64;
const sig = n => Math.round(n.height) + ":" + kids(n).map(c => c.type).join();
const facts = i => {
  const f = { 목록: [], 메뉴: [], 칸: [], 버튼: [], "아이콘 버튼": [] }, s = S[i].absoluteBoundingBox;
  for (const n of nodes[i]) {
    if (boxy(n)) {
      if (n.findAll(boxy).length) continue;
      const t = texts(n), a = n.absoluteBoundingBox;
      if (!t.length) { if (Math.abs(n.width - n.height) < 4 && !plainName.test(n.name) && kids(n).length) f["아이콘 버튼"].push(n.name); }
      else if (t.length <= 3 && one(t[0]).length <= 30) (a.width >= 160 && t[0].absoluteBoundingBox.x - a.x < 56 && n.primaryAxisAlignItems !== "CENTER" ? f.칸 : f.버튼).push(one(t[0]));
    } else if (n.layoutMode === "VERTICAL") {
      const g = {}; kids(n).forEach(c => { if (c.width >= 200 && c.height >= 32 && texts(c).length) g[sig(c)] = (g[sig(c)] || 0) + 1; });
      const m = Math.max(0, ...Object.values(g)); if (m >= 3) f.목록.push(`${n.name} ${m}줄`);
    } else if (n.layoutMode === "HORIZONTAL" && n.absoluteBoundingBox && n.absoluteBoundingBox.y - s.y < 120 && kids(n).length >= 3 && kids(n).every(c => texts(c).length === 1 && !boxy(c))) f.메뉴.push(...texts(n).map(one));
  }
  for (const k in f) f[k] = [...new Set(f[k])];
  return f;
};
const F = S.map((_, i) => facts(i));
const show = (f, not) => Object.entries(f).map(([k, v]) => [k, not ? v.filter(x => !not[k].includes(x)) : v]).filter(([, v]) => v.length).map(([k, v]) => `${k}: ${v.slice(0, 14).join(", ")}${v.length > 14 ? ` 외 ${v.length - 14}` : ""}`).join(" | ");

const groups = {}; S.forEach((_, i) => (groups[find(i)] ??= []).push(i));
const pick = node.type === "PAGE" ? null : S.findIndex(s => { let n = node; while (n && n !== s) n = n.parent; return n === s; });
if (pick === -1) return "오류: 화면 아님 (" + node.type + " " + node.name + ")";
const out = [], ask = [];
for (const g of Object.values(groups).filter(g => pick === null || g.includes(pick))) {
  // 기본 화면: 묶음 안의 다른 화면들에 가장 많이 들어 있는 화면
  const score = b => g.reduce((a, i) => a + (i === b ? 0 : cov[i][b]), 0) / Math.max(g.length - 1, 1) - path[b].length * 0.3; // 이름이 짧을수록 기본
  const light = g.filter(i => !dark[i]), from = light.length ? light : g, alike = b => score(b) + path[b].length * 0.3;
  let base = [...from].sort((a, b) => score(b) - score(a))[0];
  const steps = g.length > 1 && alike(base) < 0.6; // 서로 많이 다르면 이어지는 단계로 보고 이름순 첫 화면을 기본으로
  if (steps) base = [...from].sort((a, b) => path[a].length - path[b].length || S[a].name.localeCompare(S[b].name, "ko", { numeric: true }))[0];
  const rest = g.filter(i => i !== base);
  out.push(`\n## ${path[base][0] || S[base].name}\n- 기본: ${S[base].id} ${S[base].name} ${Math.round(S[base].width)}×${Math.round(S[base].height)}\n  - ${show(F[base]) || "요소 없음"}`);
  const title = path[base][0] || S[base].name;
  if (steps) ask.push(`${title}: 서로 많이 달라 이어지는 단계로 보임`);
  else if (rest.length && path[base].length > 1) ask.push(`${title}: 기본으로 잡은 ${S[base].name}도 상태 화면일 수 있음`);
  for (const i of rest) {
    if (dark[i] && light.length) { const m = [...light].sort((x, y) => cov[y][i] + cov[i][y] - cov[x][i] - cov[i][x])[0]; out.push(`- 어두운 버전: ${S[i].id} ${S[i].name} (밝은 화면 ${S[m].id})`); continue; }
    const added = [...new Set(nodes[i].filter(n => n.type === "TEXT" && n.characters.trim()).map(one))].filter(t => !feat[base].has("t:" + t.slice(0, 40))).join(" · ").slice(0, 140), el = show(F[i], F[base]);
    out.push(`- ${S[i].id} ${S[i].name} (기본과 ${Math.round(cov[i][base] * 100)}% 같음)${added ? `\n  - 새 글자: ${added}` : ""}${el ? `\n  - ${el}` : ""}`);
  }
}
return `# 화면 지도\n\n- 원본: ${FILE_KEY} / ${page.id} ${page.name} / 읽은 날짜 ${TODAY}\n- 화면 ${S.length}개, 작은 프레임 ${small}개는 뺌\n${out.join("\n")}\n\n## 확인 필요\n${ask.map(a => "- " + a).join("\n") || "- 없음"}`;
