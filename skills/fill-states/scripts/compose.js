// 화면을 복제하고, 파일에 이미 있는 부품을 다른 화면에서 복제해 끼운다. 원본에는 쓰지 않는다. PLAN만 바꿔 보낸다.
// ID는 모두 원본의 ID다. 끼워 넣은 부품 안쪽도 가져온 곳의 ID로 가리킨다. 같은 부품을 두 번 끼우면 마지막 것을 가리킨다.
const PLAN = {
  root: "기본 화면 ID",
  states: [{
    name: "상태 이름", from: "복제할 화면 ID", also: "먼저 똑같이 적용할 앞 상태의 이름(없으면 지운다)",
    ops: [
      { set: "글자 ID", text: "새 글자" },
      { remove: ["없앨 ID"] },
      { fade: ["흐리게 할 ID"] },
      { look: "바꿀 ID", like: "색과 선을 따라 할 ID", deep: true },
      { icon: "바꿀 아이콘 ID", with: "가져올 아이콘 ID" },
      { put: "가져올 ID", after: "이 노드 뒤(또는 before)", fill: true },
      { over: "가져올 창 ID", dim: "함께 가져올 딤 ID" },
    ],
  }],
};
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
  for (const o of s.ops) for (const id of [o.set, o.look, o.like, o.icon, o.with, o.put, o.after, o.before, o.over, o.dim, ...(o.remove || []), ...(o.fade || [])]) await load(id);
}
if (missing.length) return "오류: 노드 없음 " + missing.join(", ");
const texts = n => n.type === "TEXT" ? [n] : "findAllWithCriteria" in n ? n.findAllWithCriteria({ types: ["TEXT"] }) : [];
const fonts = new Map(), noFont = [];
for (const n of orig.values()) for (const t of texts(n)) if (t.characters) for (const s of t.getStyledTextSegments(["fontName"])) fonts.set(JSON.stringify(s.fontName), s.fontName);
await Promise.all([...fonts.values()].map(f => figma.loadFontAsync(f).catch(() => noFont.push(`${f.family} ${f.style}`))));
if (noFont.length) return "오류: 글꼴 없음 (" + noFont.join(", ") + ")";
const faded = root.findAll(n => n.opacity > 0.2 && n.opacity < 0.5)[0], notes = [], typed = [], frames = [];

const section = figma.createSection();
try {
  const pad = 100, top = 160, cols = 5;
  section.name = `🟡 ${root.name} · 빠진 상태`;
  section.fills = [{ type: "SOLID", color: { r: 1, g: 0.87, b: 0.35 } }];
  for (const s of PLAN.states) {
    const src = orig.get(s.from), copy = src.clone(), reg = new Map(), back = new Map();
    section.appendChild(copy); frames.push(copy);
    copy.name = s.from === PLAN.root ? `${root.name} / ${s.name}` : `${src.name} / ${s.name.replace(/^.*?: /, "")}`;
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
      if (o.set) { const t = get(o.set); t.characters = o.text; typed.push([t, o.text]); }
      for (const id of o.remove || []) { const n = free(id), p = n.parent; gone.set(p.id, (gone.get(p.id) || 0) + n.height + (p.itemSpacing || 0)); n.remove(); }
      for (const id of o.fade || []) get(id).opacity = faded ? faded.opacity : 0.4;
      if (o.look) {
        const wear = (n, a) => {
          for (const k of ["fills", "strokes", "strokeWeight"]) if (k in n && k in a && a[k] !== figma.mixed) n[k] = a[k];
          if (o.deep && "children" in n && "children" in a) n.children.forEach((c, i) => a.children[i] && wear(c, a.children[i]));
        };
        wear(get(o.look), orig.get(o.like));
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
          if (a.parent.layoutMode !== "NONE") n.layoutSizingHorizontal = a.layoutSizingHorizontal;
          // 옆 노드만 안쪽 여백을 가진 자리면 그 여백에 맞춘다
          if (p.layoutMode === "VERTICAL" && !p.paddingLeft && by.paddingLeft && n.layoutMode !== "NONE" && !n.paddingLeft) { n.paddingLeft = by.paddingLeft; n.paddingRight = by.paddingRight; n.paddingBottom = 12; }
        }
        if (o.fill && gone.get(p.id)) { n.layoutSizingVertical = "FIXED"; n.resize(n.width, gone.get(p.id) - (p.itemSpacing || 0)); if (n.layoutMode === "VERTICAL") n.primaryAxisAlignItems = "CENTER"; }
      }
      if (o.over) for (const id of [o.dim, o.over]) if (id) {
        const a = orig.get(id), n = a.clone(); copy.appendChild(n); pair(a, n);
        if (copy.layoutMode !== "NONE") n.layoutPositioning = "ABSOLUTE";
        if (id === o.dim) { n.x = n.y = 0; n.resize(copy.width, copy.height); } else { n.x = (copy.width - n.width) / 2; n.y = a.y; tall.push([n, a.height]); }
      }
    }
    // 창의 높이가 달라지면 가운데 자리를 지킨다
    for (const [n, h] of tall) if (!n.removed && Math.abs(n.height - h) > 0.5 && n.height < copy.height - 80) n.y = Math.max(40, n.y - (n.height - h) / 2);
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
  for (const [t, s] of live) { t.characters = s + " "; t.characters = s; }
  const blank = live.filter(([t, s]) => t.visible && s.trim() && !t.absoluteRenderBounds).map(([, s]) => s);
  return { section: section.id, frames: frames.map(f => `${f.id} ${f.name} ${Math.round(f.width)}×${Math.round(f.height)}`), sources: [...sources], notes: [...new Set(notes)], blank };
} catch (e) {
  section.remove();
  return "오류: 그리다 멈춤, 만들던 화면은 지움 (" + e.message + ")";
}
