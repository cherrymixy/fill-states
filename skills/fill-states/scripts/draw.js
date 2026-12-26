// 원본을 복제해 달라지는 부분만 바꾼다. 원본에는 쓰지 않는다. PLAN만 바꿔 보낸다.
const PLAN = {
  root: "NODE_ID", list: "목록 ID", first: "첫 줄 ID", last: "끝 줄 ID", counts: ["건수 ID"],
  states: [{ name: "상태 이름", count: "0", title: "제목", desc: "설명", button: { from: "버튼 ID", label: "버튼" }, dim: ["흐리게 할 ID"], remove: ["없앨 ID"] }],
};
const src = await figma.getNodeByIdAsync(PLAN.root);
if (!src) return "오류: 노드 없음";
let page = src; while (page.type !== "PAGE") page = page.parent;
await figma.setCurrentPageAsync(page);

const solid = n => Array.isArray(n.fills) ? n.fills.find(p => p.type === "SOLID" && p.visible !== false) : null;
const lum = c => 0.21 * c.r + 0.72 * c.g + 0.07 * c.b, sat = c => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
const texts = n => n.type === "TEXT" ? [n] : n.findAllWithCriteria({ types: ["TEXT"] });
const same = (a, b) => ["r", "g", "b"].every(k => Math.abs(a[k] - b[k]) < 0.004);
const fonts = new Map();
for (const t of texts(src)) for (const s of t.getStyledTextSegments(["fontName"])) fonts.set(JSON.stringify(s.fontName), s.fontName);
await Promise.all([...fonts.values()].map(f => figma.loadFontAsync(f)));

// 원본 노드와 같은 자리에 있는 복제본 노드를 찾는다
const at = async (copy, id) => {
  let n = await figma.getNodeByIdAsync(id); const path = [];
  while (n && n.id !== src.id) { path.unshift(n.parent.children.indexOf(n)); n = n.parent; }
  if (!n) throw new Error("노드 없음 " + id);
  return path.reduce((c, i) => c.children[i], copy);
};

const list = await figma.getNodeByIdAsync(PLAN.list);
if (!list) return "오류: 노드 없음";
const from = list.children.findIndex(n => n.id === PLAN.first), to = list.children.findIndex(n => n.id === PLAN.last);
if (from < 0 || to < from) return "오류: 노드 없음";
const rows = list.children.slice(from, to + 1);
let body = list; while (body.parent !== src) body = body.parent;
let g = list; while (g !== src && !solid(g)) g = g.parent;
const ground = solid(g).color;

// 제목과 설명은 목록과 같은 바탕에 있는 원본 글자를 복사해 쓴다
const dark = t => t.visible && t.characters && solid(t) && lum(solid(t).color) < 0.6 && sat(solid(t).color) < 0.25;
const rowTexts = rows.flatMap(texts).filter(dark);
const titleFrom = texts(body).filter(dark).sort((a, b) => b.fontSize - a.fontSize || lum(solid(a).color) - lum(solid(b).color))[0];
const groups = {};
for (const t of rowTexts) if (!same(solid(t).color, solid(titleFrom).color)) (groups[[t.fontName.style, t.fontSize, lum(solid(t).color).toFixed(2)]] ??= []).push(t);
const descFrom = (Object.values(groups).sort((a, b) => b.length - a.length)[0] || [titleFrom])[0];
const faded = src.findAll(n => n.opacity > 0.2 && n.opacity < 0.5)[0], dimTo = faded ? faded.opacity : 0.4;

const typed = [], notes = [], frames = [];
const write = (t, s) => { t.characters = s; typed.push([t, s]); };
const stack = (name, gap) => { const f = figma.createAutoLayout("VERTICAL", { name, itemSpacing: gap, counterAxisAlignItems: "CENTER" }); f.fills = []; return f; };
const section = figma.createSection();
try {
  const pad = 100, top = 160;
  section.name = `🟡 ${src.name} · 상태 화면`;
  section.fills = [{ type: "SOLID", color: { r: 1, g: 0.87, b: 0.35 } }];
  for (const [i, s] of PLAN.states.entries()) {
    const copy = src.clone();
    section.appendChild(copy); frames.push(copy);
    copy.name = `${src.name} / ${s.name}`;
    copy.x = pad + i * (src.width + 100); copy.y = top;

    const [area, dims, gone, nums] = await Promise.all([at(copy, PLAN.list), ...[s.dim, s.remove, PLAN.counts].map(ids => Promise.all(ids.map(id => at(copy, id))))]);
    // 숫자만 바꾸고 글자 모양은 그대로 둔다 (11월 같은 날짜는 건드리지 않는다)
    for (const t of nums) for (const m of [...t.characters.matchAll(/\d[\d,.]*(?=\s*(?:건|개|원|명|회|곳|%|$))/gm)].reverse()) {
      t.insertCharacters(m.index + m[0].length, s.count, "BEFORE");
      t.deleteCharacters(m.index, m.index + m[0].length);
    }
    dims.forEach(n => { n.opacity = dimTo; });

    // 줄과 없앤 부분의 높이만큼 채워 화면 크기를 원본과 같게 둔다
    let h = rows.reduce((a, r) => a + r.height, 0) + list.itemSpacing * (rows.length - 1);
    for (const n of gone) { if (n.parent === area.parent) h += n.height + area.parent.itemSpacing; n.remove(); }
    const box = stack("안내", 24), words = stack("글자", 6);
    box.primaryAxisAlignItems = "CENTER";
    area.children.slice(from, to + 1).forEach(n => n.remove());
    area.insertChild(from, box);
    box.layoutSizingHorizontal = "FILL"; box.layoutSizingVertical = "FIXED"; box.resize(box.width, h);
    box.appendChild(words);
    for (const [base, str, name] of [[titleFrom, s.title, "제목"], [descFrom, s.desc, "설명"]]) {
      const t = base.clone(); words.appendChild(t);
      t.name = name; t.textAutoResize = "WIDTH_AND_HEIGHT"; t.textAlignHorizontal = "CENTER"; write(t, str);
    }
    const b = (await figma.getNodeByIdAsync(s.button.from)).clone(); box.appendChild(b);
    b.name = `버튼/${s.button.label}`;
    // 버튼과 바탕색이 같아 안 보이면, 버튼 안의 색과 바탕색을 맞바꾼다
    if (solid(b) && same(solid(b).color, ground)) {
      const ink = solid(texts(b)[0]);
      for (const n of b.findAll(() => true)) for (const k of ["fills", "strokes"]) if (Array.isArray(n[k]) && n[k].length) n[k] = n[k].map(p => p.type === "SOLID" ? { ...p, color: ground } : p);
      b.fills = [ink]; notes.push("버튼 색을 맞바꿈");
    }
    write(texts(b)[0], s.button.label);
  }
  const w = pad * 2 + frames.length * src.width + (frames.length - 1) * 100, h = top + pad + Math.max(...frames.map(f => f.height));
  // 원본 오른쪽 100px, 겹치면 같은 줄의 다음 빈 자리
  let x = src.x + src.width + 100, hit; const y = src.y - top;
  const others = page.children.filter(n => n !== section && n !== src);
  while (hit = others.find(n => n.x < x + w && n.x + n.width > x && n.y < y + h && n.y + n.height > y)) x = hit.x + hit.width + 100;
  section.x = x; section.y = y; section.resizeWithoutConstraints(w, h);

  // 새 한글은 대체 글꼴이 늦게 와서 비어 보일 수 있다. 기다렸다가 다시 넣는다
  await new Promise(r => setTimeout(r, 2000));
  for (const [t, s] of typed) { t.characters = s + " "; t.characters = s; }
  const blank = typed.filter(([t]) => !t.absoluteRenderBounds || t.absoluteRenderBounds.width < t.characters.length * 4).map(([t]) => t.characters);
  return { section: section.id, frames: frames.map(f => `${f.id} ${f.name} ${f.width}×${f.height}`), title: `${titleFrom.id} ${titleFrom.fontName.style} ${titleFrom.fontSize}`, desc: `${descFrom.id} ${descFrom.fontName.style} ${descFrom.fontSize}`, notes, blank };
} catch (e) {
  section.remove();
  return "오류: 그리다 멈춤, 만들던 화면은 지움 (" + e.message + ")";
}
