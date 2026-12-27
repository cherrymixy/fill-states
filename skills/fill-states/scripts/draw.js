// 원본을 복제해 달라지는 부분만 바꾼다. 원본에는 쓰지 않는다. PLAN만 바꿔 보낸다.
const PLAN = {
  root: "NODE_ID", list: "목록 ID", first: "첫 줄 ID", last: "끝 줄 ID", counts: ["건수 ID"],
  states: [
    { name: "안내로 바뀌는 상태", count: "0", title: "제목", titleColor: "색을 가져올 ID", desc: "설명", button: { from: "버튼 ID", label: "버튼", icon: "아이콘 ID" }, dim: ["흐리게 할 ID"], remove: ["없앨 ID"] },
    { name: "스켈레톤 상태", skeleton: ["건수 말고 더 바꿀 ID"], hide: ["자리만 남기고 숨길 ID"], replace: [["원래 글자", "새 글자"]] },
  ],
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
const noFont = [];
await Promise.all([...fonts.values()].map(f => figma.loadFontAsync(f).catch(() => noFont.push(`${f.family} ${f.style}`))));
if (noFont.length) return "오류: 글꼴 없음 (" + noFont.join(", ") + ")";

const notes = [], detach = n => { notes.push("분리함: " + n.name); return n.detachInstance(); };
// 원본 노드와 같은 자리에 있는 복제본 노드를 찾는다
const at = async (copy, id) => {
  let n = await figma.getNodeByIdAsync(id); const path = [];
  while (n && n.id !== src.id) { path.unshift(n.parent.children.indexOf(n)); n = n.parent; }
  if (!n) throw new Error("노드 없음 " + id);
  // 인스턴스 안은 고칠 수 없으니 복제본에서만 분리한다
  return path.reduce((c, i) => (c.type === "INSTANCE" ? detach(c) : c).children[i], copy);
};

const list = await figma.getNodeByIdAsync(PLAN.list);
if (!list) return "오류: 노드 없음";
const from = list.children.findIndex(n => n.id === PLAN.first), to = list.children.findIndex(n => n.id === PLAN.last);
if (from < 0 || to < from) return "오류: 노드 없음";
const rows = list.children.slice(from, to + 1);
let body = list; while (body.parent !== src) body = body.parent;
let g = list; while (g !== src && !solid(g)) g = g.parent;
const ground = solid(g).color, far = c => Math.abs(lum(c) - lum(ground));

// 제목과 설명은 목록과 같은 바탕에 있는 원본 글자를 복사해 쓴다. 밝은 화면과 어두운 화면 모두 바탕과의 밝기 차이로 고른다
const clear = t => t.visible && t.characters && solid(t) && far(solid(t).color) > 0.4 && sat(solid(t).color) < 0.25;
const rowTexts = rows.flatMap(texts).filter(clear);
const titleFrom = texts(body).filter(clear).sort((a, b) => b.fontSize - a.fontSize || far(solid(b).color) - far(solid(a).color))[0];
const groups = {};
for (const t of rowTexts) if (!same(solid(t).color, solid(titleFrom).color)) (groups[[t.fontName.style, t.fontSize, lum(solid(t).color).toFixed(2)]] ??= []).push(t);
const descFrom = (Object.values(groups).sort((a, b) => b.length - a.length)[0] || [titleFrom])[0];
const faded = src.findAll(n => n.opacity > 0.2 && n.opacity < 0.5)[0], dimTo = faded ? faded.opacity : 0.4;

// 스켈레톤 색은 원본에서 가장 많이 쓴 연한 선 색, 색이 있는 바탕 위의 흰 글자 자리는 반투명 흰색
const lines = {};
for (const n of body.findAll(n => Array.isArray(n.strokes))) for (const p of n.strokes) if (p.type === "SOLID" && far(p.color) > 0.01 && far(p.color) < 0.2) (lines[JSON.stringify(p.color)] ??= []).push(p.color);
const bone = (Object.values(lines).sort((a, b) => b.length - a.length)[0] || [solid(descFrom).color])[0];
const whiteText = (t, p) => { let n = t; while ((n = n.parent) !== src && !solid(n)); return p && lum(p.color) > 0.9 && (lum(ground) > 0.5 || n === src); };
const bar = (w, h, light, radius) => {
  const b = figma.createRectangle(); b.name = "스켈레톤"; b.resize(Math.max(w, 1), Math.max(h, 1)); b.cornerRadius = radius ?? Math.min(h / 2, 12);
  b.fills = [light ? { type: "SOLID", color: { r: 1, g: 1, b: 1 }, opacity: 0.35 } : { type: "SOLID", color: bone }]; return b;
};
// 같은 모양의 줄끼리 같은 칸의 막대 길이를 가운데 값으로 맞춘다
const inkW = t => t.absoluteRenderBounds ? t.absoluteRenderBounds.width : t.width * 0.8, even = new Map(), kinds = {};
for (const r of rows) (kinds[Math.round(r.height) + ":" + texts(r).length] ??= []).push(texts(r));
for (const k of Object.values(kinds)) k[0].forEach((_, c) => {
  const ws = k.map(r => inkW(r[c])).sort((a, b) => a - b), w = Math.round(ws[Math.floor(ws.length / 2)]);
  k.forEach(r => even.set(r[c].id, w));
});
// a는 원본, n은 복제본. 글자는 같은 자리와 폭의 막대로, 그림은 같은 크기의 면으로 바꾸고 작은 아이콘은 숨긴다
const bones = (a, n) => {
  if (!a.visible) return;
  if (a.type === "TEXT") {
    const slot = figma.createFrame(), rows = a.characters.split("\n"), lh = a.height / rows.length, h = Math.round(Math.min(a.getRangeFontSize(0, 1) * 0.85, lh));
    const w = even.get(a.id) ?? inkW(a), box = a.layoutSizingHorizontal === "HUG" ? Math.max(w, even.has(a.id) ? 0 : a.width) : a.width;
    const x = { RIGHT: box - w, CENTER: (box - w) / 2 }[a.textAlignHorizontal] ?? 0, long = Math.max(...rows.map(s => s.length));
    slot.name = "스켈레톤"; slot.fills = []; slot.clipsContent = false; slot.resize(box, a.height);
    n.parent.insertChild(n.parent.children.indexOf(n), slot);
    if (n.parent.layoutMode === "NONE") { slot.x = n.x; slot.y = n.y; } else { slot.layoutAlign = n.layoutAlign; slot.layoutGrow = n.layoutGrow; }
    rows.forEach((s, i) => { const b = bar(w * s.length / long, h, whiteText(a, solid(a))); slot.appendChild(b); b.x = x; b.y = lh * i + (lh - h) / 2; });
    n.remove();
  } else if ("children" in a && texts(a).length) {
    if (n.type === "INSTANCE") n = detach(n);
    const kids = [...n.children]; a.children.forEach((c, i) => bones(c, kids[i]));
  } else if (a.width <= 24 || a.height <= 24) n.opacity = 0;
  else {
    const b = bar(a.width, a.height, false, typeof a.cornerRadius === "number" ? a.cornerRadius : 8);
    n.parent.insertChild(n.parent.children.indexOf(n), b); if (n.parent.layoutMode === "NONE") { b.x = n.x; b.y = n.y; } n.remove();
  }
};

const typed = [], frames = [];
const write = (t, s) => { t.characters = s; typed.push([t, s]); };
const stack = (name, gap) => { const f = figma.createAutoLayout("VERTICAL", { name, itemSpacing: gap, counterAxisAlignItems: "CENTER" }); f.fills = []; return f; };
const section = figma.createSection();
try {
  const pad = 100, top = 160;
  section.name = `🟡 ${src.name} · ${texts(src).some(t => /[가-힣]/.test(t.characters)) ? "빠진 상태" : "Missing states"}`;
  section.fills = [{ type: "SOLID", color: { r: 1, g: 0.87, b: 0.35 } }];
  for (const [i, s] of PLAN.states.entries()) {
    const copy = src.clone();
    section.appendChild(copy); frames.push(copy);
    copy.name = `${src.name} / ${s.name}`;
    copy.x = pad + i * (src.width + 100); copy.y = top;

    const find = async ids => { const o = []; for (const id of ids || []) o.push(await at(copy, id)); return o; };
    const area = await at(copy, PLAN.list), dims = await find(s.dim), gone = await find(s.remove), nums = await find(PLAN.counts);
    for (const [a, b] of s.replace || []) for (const t of texts(copy)) if (t.characters === a) write(t, b);
    if (s.skeleton) {
      (await find(s.hide)).forEach(n => { n.opacity = 0; });
      const more = await find(s.skeleton), kids = area.children.slice(from, to + 1);
      for (const [ids, ns] of [[PLAN.counts, nums], [s.skeleton, more]]) for (const [j, id] of ids.entries()) bones(await figma.getNodeByIdAsync(id), ns[j]);
      rows.forEach((r, j) => bones(r, kids[j]));
      continue;
    }
    // 숫자만 바꾸고(숫자가 아닌 값이면 단위까지) 글자 모양은 그대로 둔다 (11월 같은 날짜는 건드리지 않는다)
    const unit = "\\s*(?:건|개|원|명|회|곳|%|(?!of\\b)[A-Za-z]+|$)", num = new RegExp(/\d/.test(s.count) ? `\\d[\\d,.]*(?=${unit})` : `\\d[\\d,.]*${unit}`, "gm");
    for (const t of nums) for (const m of [...t.characters.matchAll(num)].reverse()) {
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
      if (name === "제목" && s.titleColor) t.fills = [{ type: "SOLID", color: solid(await figma.getNodeByIdAsync(s.titleColor)).color }];
    }
    const b = (await figma.getNodeByIdAsync(s.button.from)).clone(); box.appendChild(b);
    b.name = `버튼/${s.button.label}`;
    if (s.button.icon !== undefined) {
      const old = b.children.find(n => !texts(n).length);
      if (old) {
        if (s.button.icon) {
          const ic = (await figma.getNodeByIdAsync(s.button.icon)).clone(), ink = solid(texts(b)[0]);
          b.insertChild(b.children.indexOf(old), ic); ic.rescale(old.width / ic.width);
          for (const n of ic.findAll(() => true)) for (const k of ["fills", "strokes"]) if (Array.isArray(n[k]) && n[k].length) n[k] = n[k].map(p => p.type === "SOLID" ? { ...ink } : p);
        }
        old.remove();
      }
    }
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
  const blank = typed.filter(([t]) => !t.removed).filter(([t]) => !t.absoluteRenderBounds || t.absoluteRenderBounds.width < t.characters.length * 4).map(([t]) => t.characters);
  return { section: section.id, frames: frames.map(f => `${f.id} ${f.name} ${f.width}×${f.height}`), title: `${titleFrom.id} ${titleFrom.fontName.style} ${titleFrom.fontSize}`, desc: `${descFrom.id} ${descFrom.fontName.style} ${descFrom.fontSize}`, notes, blank };
} catch (e) {
  section.remove();
  return "오류: 그리다 멈춤, 만들던 화면은 지움 (" + e.message + ")";
}
