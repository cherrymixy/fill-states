// 읽기 전용. 만든 화면에서 글자 잘림, 겹침, 원본에 없는 색과 글자 스타일을 찾고 한 장으로 캡처한다. 원본에도 있던 문제는 뺀다.
const SOURCES = ["원본과 부품을 가져온 화면 ID"], SECTION = "", SHOT = true;
const srcs = await Promise.all(SOURCES.map(id => figma.getNodeByIdAsync(id)));
if (srcs.includes(null)) return "오류: 노드 없음";
let page = srcs[0]; while (page.type !== "PAGE") page = page.parent;
await figma.setCurrentPageAsync(page);
// 비워 두면 방금 그린 섹션
const section = SECTION ? await figma.getNodeByIdAsync(SECTION) : page.children.filter(n => n.type === "SECTION").pop();
if (!section) return "오류: 노드 없음";

const hex = c => "#" + [c.r, c.g, c.b].map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
const scan = root => {
  const colors = new Map(), styles = new Map(), found = [], items = [];
  const walk = (n, clip, layer) => {
    if (!n.visible || n.opacity === 0) return;
    for (const k of ["fills", "strokes"]) if (Array.isArray(n[k])) for (const p of n[k]) if (p.visible !== false)
      for (const c of p.type === "SOLID" ? [p.color] : (p.gradientStops || []).map(s => s.color)) if (!colors.has(hex(c))) colors.set(hex(c), n);
    const add = (kind, more) => found.push({ kind, id: n.id, key: kind + n.parent.name, text: (n.characters || n.name).slice(0, 30), more });
    if (n.type === "TEXT" && n.characters.trim()) {
      for (const g of n.getStyledTextSegments(["fontName", "fontSize"])) { const k = `${g.fontName.family} ${g.fontName.style} ${g.fontSize}`; if (!styles.has(k)) styles.set(k, n); }
      const r = n.absoluteRenderBounds, b = n.absoluteBoundingBox;
      if (!r) add("글자 안 보임");
      else {
        // 화면 밖이나 상자 밖으로 나가면 그려진 범위가 상자보다 좁아지므로 글자 상자로도 본다
        const out = Math.max(...clip.map(c => Math.max(c.x - b.x, c.y - b.y, b.x + b.width - c.x - c.width, b.y + b.height - c.y - c.height)));
        const over = n.textAutoResize === "NONE" ? r.height - b.height : 0;
        if (out > 1 || over > 1) add("글자 잘림", Math.round(Math.max(out, over)) + "px");
        items.push({ n, r, layer });
      }
    } else if (n.type === "RECTANGLE" && n.name === "스켈레톤") items.push({ n, r: n.absoluteBoundingBox, layer });
    if ("children" in n) for (const c of n.children) walk(c, n.clipsContent ? [...clip, n.absoluteBoundingBox] : clip, n === root && c.layoutPositioning === "ABSOLUTE" ? c.id : layer);
  };
  walk(root, [root.absoluteBoundingBox]);
  items.forEach((a, i) => items.slice(i + 1).forEach(b => {
    if (a.layer !== b.layer) return; // 떠 있는 창은 뒤 화면을 덮는 것이 정상이다
    const w = Math.min(a.r.x + a.r.width, b.r.x + b.r.width) - Math.max(a.r.x, b.r.x), h = Math.min(a.r.y + a.r.height, b.r.y + b.r.height) - Math.max(a.r.y, b.r.y);
    if (w > 1 && h > 1) found.push({ kind: "겹침", id: a.n.id + " " + b.n.id, key: "겹침" + a.n.parent.name + b.n.parent.name, text: (a.n.characters || a.n.name) + " / " + (b.n.characters || b.n.name), more: `${Math.round(w)}×${Math.round(h)}px` });
  }));
  return { colors, styles, found };
};
const bases = srcs.map(scan), known = new Set(bases.flatMap(b => b.found.map(f => f.key)));
const result = {};
for (const f of section.children) {
  const now = scan(f);
  result[`${f.id} ${f.name}`] = [
    ...now.found.filter(p => !known.has(p.key)).map(p => `${p.kind}: ${p.id} "${p.text}" ${p.more || ""}`.trim()),
    ...[...now.colors].filter(([c]) => !bases.some(b => b.colors.has(c))).map(([c, n]) => `원본에 없는 색: ${n.id} ${n.name} ${c}`),
    ...[...now.styles].filter(([k]) => !bases.some(b => b.styles.has(k))).map(([k, n]) => `원본에 없는 글자 스타일: ${n.id} ${k}`),
  ];
}
if (SHOT) await section.screenshot({ scale: Math.min(0.5, 2400 / section.width) });
return result;
