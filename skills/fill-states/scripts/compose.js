// 화면을 복제하고, 파일에 이미 있는 부품을 다른 화면에서 복제해 끼운다. 원본에는 쓰지 않는다. PLANS만 바꿔 보낸다. 메뉴마다 하나씩, 여러 메뉴를 한 번에 그린다.
// ID는 모두 원본의 ID다. 끼워 넣은 부품 안쪽도 가져온 곳의 ID로 가리킨다. 같은 부품을 두 번 끼우면 마지막 것을 가리킨다.
const PLANS = [{
  root: "기본 화면 ID",
  states: [{
    name: "상태 이름", title: "화면 이름을 직접 정할 때만", from: "복제할 화면 ID", also: "먼저 똑같이 적용할 앞 상태의 이름(없으면 지운다)",
    ops: [
      { set: "글자 ID", text: "새 글자" },
      { remove: ["없앨 ID"] },
      { fade: ["흐리게 할 ID"] },
      { skeleton: ["글자 ID나 줄이 든 목록 ID"], hide: ["자리만 남기고 숨길 ID"] },
      { look: "바꿀 ID", like: "색과 선을 따라 할 ID", deep: true },
      { icon: "바꿀 아이콘 ID", with: "가져올 아이콘 ID" },
      { put: "가져올 ID", after: "이 노드 뒤(또는 before)", fill: true },
      { over: "가져올 창 ID", dim: "함께 가져올 딤 ID" },
    ],
  }],
}];
const run = async PLAN => {
const root = await figma.getNodeByIdAsync(PLAN.root);
if (!root) return "오류: 노드 없음 " + PLAN.root;
let page = root; while (page.type !== "PAGE") page = page.parent;
await figma.setCurrentPageAsync(page);

const orig = new Map(), sources = new Set([root.id]), missing = [];
const load = async id => {
  if (!id || orig.has(id)) return;
  const n = await figma.getNodeByIdAsync(id); if (!n) return missing.push(id);
  orig.set(id, n); let t = n; while (t.parent.type !== "PAGE" && t.parent.type !== "SECTION") t = t.parent; sources.add(t.id);
};
for (const s of PLAN.states) {
  await load(s.from);
  for (const o of s.ops) for (const id of [o.set, o.look, o.like, o.icon, o.with, o.put, o.after, o.before, o.over, o.dim, ...(o.remove || []), ...(o.fade || []), ...(o.skeleton || []), ...(o.hide || [])]) await load(id);
}
if (missing.length) return "오류: 노드 없음 " + missing.join(", ");
const texts = n => n.type === "TEXT" ? [n] : "findAllWithCriteria" in n ? n.findAllWithCriteria({ types: ["TEXT"] }) : [];
const fonts = new Map(), noFont = [];
for (const n of orig.values()) for (const t of texts(n)) if (t.characters) for (const s of t.getStyledTextSegments(["fontName"])) fonts.set(JSON.stringify(s.fontName), s.fontName);
await Promise.all([...fonts.values()].map(f => figma.loadFontAsync(f).catch(() => noFont.push(`${f.family} ${f.style}`))));
if (noFont.length) return "오류: 글꼴 없음 (" + noFont.join(", ") + ")";
const faded = root.findAll(n => n.opacity > 0.2 && n.opacity < 0.5)[0], notes = [], typed = [], frames = [];

// 스켈레톤: 글자는 같은 자리의 막대로, 그림은 같은 크기의 면으로 바꾸고 작은 아이콘은 숨긴다. 색은 가장 많이 쓴 연한 선 색
const lum = c => 0.21 * c.r + 0.72 * c.g + 0.07 * c.b, solid = n => Array.isArray(n.fills) ? n.fills.find(p => p.type === "SOLID" && p.visible !== false) : null;
const pale = {}; for (const n of root.findAll(n => Array.isArray(n.strokes))) for (const p of n.strokes) if (p.type === "SOLID" && lum(p.color) > 0.8 && lum(p.color) < 0.99) (pale[JSON.stringify(p.color)] ??= []).push(p.color);
const bone = (Object.values(pale).sort((a, b) => b.length - a.length)[0] || [{ r: 0.9, g: 0.92, b: 0.95 }])[0], even = new Map(), inkW = t => t.absoluteRenderBounds ? t.absoluteRenderBounds.width : t.width * 0.8;
const bar = (w, h, light, radius) => { const b = figma.createRectangle(); b.name = "스켈레톤"; b.resize(Math.max(w, 1), Math.max(h, 1)); b.cornerRadius = radius ?? Math.min(h / 2, 12); b.fills = [light ? { type: "SOLID", color: { r: 1, g: 1, b: 1 }, opacity: 0.35 } : { type: "SOLID", color: bone }]; return b; };
const bones = (a, n) => {
  if (!a.visible) return;
  if (a.type === "TEXT") {
    const lines = a.characters.split("\n"), lh = a.height / lines.length, h = Math.round(Math.min(a.getRangeFontSize(0, 1) * 0.85, lh)), w = even.get(a.id) ?? inkW(a), box = a.layoutSizingHorizontal === "HUG" ? Math.max(w, even.has(a.id) ? 0 : a.width) : a.width;
    let g = a; while ((g = g.parent) && g.type !== "PAGE" && !solid(g)); const light = solid(a) && lum(solid(a).color) > 0.9 && !(g && lum(solid(g)?.color || { r: 1, g: 1, b: 1 }) < 0.6 && g.height < 60);
    const slot = figma.createFrame(), x = { RIGHT: box - w, CENTER: (box - w) / 2 }[a.textAlignHorizontal] ?? 0, long = Math.max(...lines.map(s => s.length));
    slot.name = "스켈레톤"; slot.fills = []; slot.clipsContent = false; slot.resize(Math.max(box, 1), a.height); n.parent.insertChild(n.parent.children.indexOf(n), slot);
    if (n.parent.layoutMode === "NONE") { slot.x = n.x; slot.y = n.y; } else { slot.layoutAlign = n.layoutAlign; slot.layoutGrow = n.layoutGrow; }
    lines.forEach((s, i) => { const b = bar(w * s.length / long, h, light); slot.appendChild(b); b.x = x; b.y = lh * i + (lh - h) / 2; }); n.remove();
  } else if ("children" in a && texts(a).length) {
    if (n.type === "INSTANCE") n = n.detachInstance();
    const kids = [...n.children]; a.children.forEach((c, i) => bones(c, kids[i]));
  } else if (a.width <= 24 || a.height <= 24 && a.width < a.height * 4) n.opacity = 0;
  else { const b = bar(a.width, a.height, false, typeof a.cornerRadius === "number" ? a.cornerRadius : 8); n.parent.insertChild(n.parent.children.indexOf(n), b); if (n.parent.layoutMode === "NONE") { b.x = n.x; b.y = n.y; } n.remove(); }
};
// 낱말 수가 같으면 달라진 낱말만 바꿔 섞인 굵기와 색을 지킨다
const write = (t, s) => {
  const mixed = t.fontName === figma.mixed || t.fills === figma.mixed || t.fontSize === figma.mixed, A = t.characters.split(/(\s+)/), B = s.split(/(\s+)/);
  if (!mixed || A.length !== B.length) { t.characters = s; typed.push([t, s]); return; }
  let at = t.characters.length;
  for (let i = A.length - 1; i >= 0; i--) { at -= A[i].length; if (A[i] !== B[i]) { t.insertCharacters(at + A[i].length, B[i], "BEFORE"); t.deleteCharacters(at, at + A[i].length); } }
  typed.push([t]);
};

const section = figma.createSection();
try {
  const pad = 100, top = 160, cols = 5;
  section.name = `🟡 ${root.name} · ${texts(root).some(t => /[가-힣]/.test(t.characters)) ? "빠진 상태" : "Missing states"}`;
  section.fills = [{ type: "SOLID", color: { r: 1, g: 0.87, b: 0.35 } }];
  for (const s of PLAN.states) {
    const src = orig.get(s.from), copy = src.clone(), reg = new Map(), back = new Map();
    section.appendChild(copy); frames.push(copy);
    copy.name = s.title ? s.title : s.from === PLAN.root ? `${root.name} / ${s.name}` : `${src.name} / ${s.name.replace(/^.*?: /, "")}`;
    // 원본과 복제본을 나란히 훑어 원본 ID로 복제본 노드를 찾게 한다
    const pair = (a, b) => { reg.set(a.id, b); back.set(b.id, a); if ("children" in a) a.children.forEach((c, i) => pair(c, b.children[i])); };
    pair(src, copy);
    const get = id => { const n = reg.get(id); if (!n || n.removed) throw new Error(`${s.name}: 이 화면에 없는 노드 ${id}`); return n; };
    // 인스턴스 안에서는 넣고 뺄 수 없으니 복제본에서만 분리한다
    const free = id => {
      for (;;) {
        let n = get(id), box = null; for (let p = n.parent; p !== copy.parent; p = p.parent) if (p.type === "INSTANCE") box = p;
        if (!box) return n;
        const a = back.get(box.id); notes.push("분리함: " + box.name); pair(a, box.detachInstance());
      }
    };
    const tall = copy.children.filter(n => n.layoutPositioning === "ABSOLUTE").map(n => [n, n.height]), gone = new Map();
    const chain = n => { const p = n.also && PLAN.states.find(x => x.name === n.also); return [...(p ? chain(p) : []), ...n.ops]; };
    for (const o of chain(s)) {
      if (o.set) write(get(o.set), o.text);
      if (o.skeleton) {
        const all = o.skeleton.map(id => orig.get(id)), kinds = {};
        // 같은 모양의 줄끼리 같은 칸의 막대 길이를 가운데 값으로 맞춘다
        for (const r of all.flatMap(a => [a, ...("children" in a ? a.children : [])])) if (texts(r).length) (kinds[[Math.round(r.height), texts(r).length, r.type === "TEXT" ? Math.round(r.absoluteTransform[0][2]) : ""]] ??= []).push(texts(r));
        for (const k of Object.values(kinds)) if (k.length > 1) k[0].forEach((_, c) => { const ws = k.map(r => inkW(r[c])).sort((x, y) => x - y); k.forEach(r => even.has(r[c].id) || even.set(r[c].id, Math.round(ws[ws.length >> 1]))); });
        for (const a of all) bones(a, free(a.id));
      }
      for (const id of o.hide || []) get(id).opacity = 0;
      for (const id of o.remove || []) { const n = free(id), p = n.parent; gone.set(p.id, p.layoutMode === "HORIZONTAL" ? Math.max(gone.get(p.id) || 0, n.height + p.itemSpacing) : (gone.get(p.id) || 0) + n.height + (p.itemSpacing || 0)); n.remove(); }
      for (const id of o.fade || []) get(id).opacity = faded ? faded.opacity : 0.4;
      if (o.look) {
        const wear = (n, a) => {
          for (const k of ["fills", "strokes", "strokeWeight"]) if (k in n && k in a && a[k] !== figma.mixed) n[k] = a[k];
          if (o.deep && "children" in n && "children" in a) n.children.forEach((c, i) => a.children[i] && wear(c, a.children[i]));
        };
        wear(get(o.look), orig.get(o.like)); get(o.look).opacity = orig.get(o.like).opacity;
      }
      if (o.icon) {
        const old = free(o.icon), n = orig.get(o.with).clone(), ink = x => [x, ...("findAll" in x ? x.findAll(() => true) : [])].flatMap(v => ["strokes", "fills"].flatMap(k => Array.isArray(v[k]) ? v[k] : [])).find(p => p.type === "SOLID" && p.visible !== false), c = ink(old);
        old.parent.insertChild(old.parent.children.indexOf(old), n); n.rescale(old.width / n.width); n.x = old.x; n.y = old.y;
        if (c) for (const v of n.findAll(() => true)) for (const k of ["fills", "strokes"]) if (Array.isArray(v[k]) && v[k].length) v[k] = v[k].map(p => p.type === "SOLID" ? { ...p, color: c.color } : p);
        old.remove();
      }
      if (o.put) {
        const a = orig.get(o.put), n = a.clone(), by = free(o.after || o.before), p = by.parent;
        p.insertChild(p.children.indexOf(by) + (o.after ? 1 : 0), n); pair(a, n);
        if (p.layoutMode !== "NONE") {
          if (p.layoutMode === "HORIZONTAL" && p.counterAxisAlignItems === "MIN") p.counterAxisAlignItems = "CENTER";
          if (a.parent.layoutMode !== "NONE") n.layoutSizingHorizontal = a.layoutSizingHorizontal;
          // 옆 노드만 안쪽 여백을 가진 자리면 그 여백에 맞춘다
          if (p.layoutMode === "VERTICAL" && !p.paddingLeft && by.paddingLeft && !solid(by) && !(by.strokes || []).length && n.layoutMode !== "NONE" && !n.paddingLeft) { n.paddingLeft = by.paddingLeft; n.paddingRight = by.paddingRight; n.paddingBottom = 12; }
        }
        if (o.fill && gone.get(p.id)) { n.layoutSizingVertical = "FIXED"; n.resize(n.width, gone.get(p.id) - (p.itemSpacing || 0)); if (n.layoutMode === "VERTICAL") n.primaryAxisAlignItems = "CENTER"; }
      }
      if (o.over) for (const id of [o.dim, o.over]) if (id) {
        const a = orig.get(id), n = a.clone(); copy.appendChild(n); pair(a, n);
        if (copy.layoutMode !== "NONE") n.layoutPositioning = "ABSOLUTE";
        if (id === o.dim) { n.x = n.y = 0; n.resize(copy.width, copy.height); } else { n.x = (copy.width - n.width) / 2; n.y = a.y; tall.push([n, a.height]); }
      }
    }
    // 가운데 뜬 창은 높이가 달라져도 가운데를 지킨다. 위에 붙어 열리는 것은 그대로 둔다
    for (const [n, h] of tall) if (!n.removed && Math.abs(n.height - h) > 0.5 && n.height < copy.height - 80 && Math.abs(n.x + n.width / 2 - copy.width / 2) < 2) n.y = Math.max(40, n.y - (n.height - h) / 2);
    if (copy.height < src.height) { copy.layoutSizingVertical = "FIXED"; copy.resize(copy.width, src.height); }
  }
  const w0 = Math.max(...frames.map(f => f.width)), h0 = Math.max(...frames.map(f => f.height));
  frames.forEach((f, i) => { f.x = pad + (i % cols) * (w0 + 100); f.y = top + Math.floor(i / cols) * (h0 + 100); });
  const n = Math.min(cols, frames.length), w = pad * 2 + n * w0 + (n - 1) * 100, h = top + pad + Math.ceil(frames.length / cols) * (h0 + 100) - 100;
  // 기본 화면 오른쪽 100px, 겹치면 같은 줄의 다음 빈 자리
  let x = root.x + root.width + 100, hit; const y = root.y - top;
  const others = page.children.filter(k => k !== section && k !== root);
  while (hit = others.find(k => k.x < x + w && k.x + k.width > x && k.y < y + h && k.y + k.height > y)) x = hit.x + hit.width + 100;
  section.x = x; section.y = y; section.resizeWithoutConstraints(w, h);

  // 새 한글은 대체 글꼴이 늦게 와서 비어 보일 수 있다. 기다렸다가 다시 넣는다
  await new Promise(r => setTimeout(r, 2000));
  const live = typed.filter(([t]) => !t.removed);
  for (const [t, s] of live) if (s === undefined) { const n = t.characters.length; t.insertCharacters(n, " ", "BEFORE"); t.deleteCharacters(n, n + 1); } else { t.characters = s + " "; t.characters = s; }
  const blank = live.filter(([t, s]) => t.visible && s?.trim() && !t.absoluteRenderBounds).map(([, s]) => s);
  return { section: section.id, frames: frames.map(f => `${f.id} ${f.name} ${Math.round(f.width)}×${Math.round(f.height)}`), sources: [...sources], notes: [...new Set(notes)], blank };
} catch (e) {
  section.remove();
  return "오류: 그리다 멈춤, 만들던 화면은 지움 (" + e.message + ")";
}
};
const done = [];
for (const p of PLANS) done.push(await run(p));
return done;
