// 읽기 전용. 화면의 레이어를 ID와 함께 짧게 돌려준다. 짝을 주면 짝에 없는 부분만 보여준다.
const SCREENS = [["화면 ID", "비교할 기본 화면 ID 또는 null"]];
const hex = p => { const f = Array.isArray(p) && p.find(x => x.type === "SOLID" && x.visible !== false); return f ? "#" + [f.color.r, f.color.g, f.color.b].map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("") : ""; };
const texts = n => n.type === "TEXT" ? [n] : "findAllWithCriteria" in n ? n.findAllWithCriteria({ types: ["TEXT"] }).filter(t => t.visible && t.characters.trim()) : [];
const sig = n => n.name + "|" + hex(n.fills) + hex(n.strokes) + "|" + texts(n).map(t => t.characters + hex(t.fills)).join("|");
const out = [];
for (const [id, pair] of SCREENS) {
  const s = await figma.getNodeByIdAsync(id), b = pair && await figma.getNodeByIdAsync(pair);
  if (!s || pair && !b) return "오류: 노드 없음";
  let page = s; while (page.type !== "PAGE") page = page.parent;
  if (figma.currentPage !== page) await figma.setCurrentPageAsync(page);
  const all = b ? b.findAll(() => true) : [], known = new Set(all.map(sig)), names = new Set(all.map(n => n.name));
  const line = (n, d) => out.push(" ".repeat(d) + n.id + " " + (n.type === "TEXT" ? `"${n.characters.slice(0, 60)}" ${n.fontSize} ${hex(n.fills)}` : `${n.name} ${Math.round(n.width)}×${Math.round(n.height)} ${hex(n.fills)}${hex(n.strokes) && " 선" + hex(n.strokes)}`));
  // 짝에 없던 이름이면 새로 생긴 부분이니 안쪽까지 모두 보여준다
  const walk = (n, d, fresh) => {
    if (!n.visible || !fresh && known.has(sig(n))) return;
    fresh ||= !!b && !names.has(n.name);
    const kids = "children" in n ? n.children.filter(c => c.visible) : [], t = texts(n);
    // 글자가 4개 이상인 가로 줄이 되풀이되면 한 줄로 줄인다
    if (n.layoutMode === "HORIZONTAL" && t.length > 3 && n.parent.children.filter(c => c.height === n.height && texts(c).length === t.length).length > 2) return out.push(" ".repeat(d) + n.id + " " + n.name + ": " + t.map(x => x.characters).join(" | "));
    line(n, d);
    if (t.length || kids.some(c => c.type !== "VECTOR")) kids.forEach(c => c.type !== "VECTOR" && walk(c, d + 1, fresh));
  };
  out.push("### " + s.name); s.children.forEach(c => walk(c, 0));
}
return out.join("\n");
