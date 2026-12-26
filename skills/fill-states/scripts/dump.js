// 읽기 전용. 지금 Figma에 있는 화면 값을 압축해 돌려준다. 결과가 길어 파일로 저장되고, build.mjs가 그 파일을 읽는다.
const IDS = ["화면 ID"];
const K = "type opacity layoutMode layoutPositioning layoutSizingHorizontal layoutSizingVertical itemSpacing counterAxisSpacing layoutWrap primaryAxisAlignItems counterAxisAlignItems paddingTop paddingRight paddingBottom paddingLeft cornerRadius clipsContent minWidth maxWidth minHeight maxHeight textAutoResize textAlignHorizontal".split(" ");
const LINE = "strokesIncludedInLayout strokeAlign strokeCap strokeJoin dashPattern strokeWeight".split(" "), SIDES = ["Top", "Right", "Bottom", "Left"].map(k => `stroke${k}Weight`), CORNERS = ["topLeft", "topRight", "bottomRight", "bottomLeft"].map(k => k + "Radius");
const VEC = ["VECTOR", "BOOLEAN_OPERATION", "STAR", "POLYGON", "LINE"], skip = { layoutSizingHorizontal: "FIXED", layoutSizingVertical: "FIXED", primaryAxisAlignItems: "MIN", counterAxisAlignItems: "MIN", textAlignHorizontal: "LEFT", strokeCap: "NONE", strokeJoin: "MITER", layoutMode: "NONE", layoutPositioning: "AUTO", opacity: 1, layoutWrap: "NO_WRAP" };
const hex = (c, o = 1) => [c.r, c.g, c.b, (c.a ?? 1) * o].map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
// 단색은 색 글자 하나로, 나머지는 종류와 색 멈춤으로 적는다
const paints = p => Array.isArray(p) ? p.filter(q => q.visible !== false).map(q => q.type === "SOLID" ? hex(q.color, q.opacity) : { t: q.type, s: q.gradientStops && q.gradientStops.map(s => [s.position, hex(s.color, q.opacity)]), m: q.gradientTransform && q.gradientTransform.map(r => r.map(v => v.toFixed(4))) }) : [];
const pool = new Map(), num = (k, v) => typeof v === "number" ? Math.round(v * 100) / 100 : v;
const put = o => { const s = JSON.stringify(o, num); if (!pool.has(s)) pool.set(s, pool.size); return pool.get(s); };
// 도넛 조각처럼 일부만 그린 원도 그림으로 받는다
const vec = n => VEC.includes(n.type) || (n.type === "ELLIPSE" && (n.arcData.innerRadius > 0 || Math.abs(n.arcData.endingAngle - n.arcData.startingAngle) < 6.28));
const one = (n, p, ids) => {
  ids.push(n.id[0] === "I" ? "" : n.id);
  const box = { w: n.width, h: n.height }, o = {}; // o는 같은 모양끼리 함께 쓰는 값
  if (p) {
    const [[a, b, c], [d, e, f]] = p.absoluteTransform, [[A, B, C], [D, E, F]] = n.absoluteTransform, k = a * e - b * d, X = C - c, Y = F - f;
    box.x = (e * X - b * Y) / k; box.y = (a * Y - d * X) / k;
    const m = [(e * A - b * D) / k, (a * D - d * A) / k, (e * B - b * E) / k, (a * E - d * B) / k]; if (Math.abs(m[0] - 1) + Math.abs(m[1]) + Math.abs(m[2]) + Math.abs(m[3] - 1) > 0.001) box.m = m.map(v => v.toFixed(4));
  }
  const copy = ks => { for (const k of ks) if (k in n) { const v = n[k]; if (typeof v !== "symbol" && v !== skip[k] && (v || k === "opacity") && !(Array.isArray(v) && !v.length)) o[k] = v; } };
  copy(K); if (typeof n.cornerRadius === "symbol") copy(CORNERS);
  for (const k of ["fills", "strokes"]) { const v = paints(n[k]); if (v.length) o[k] = v; }
  if (o.strokes) { copy(LINE); if (typeof n.strokeWeight === "symbol") copy(SIDES); }
  const fx = (n.effects || []).filter(e => e.visible); if (fx.length) o.effects = fx.map(e => ({ type: e.type, color: e.color && hex(e.color), offset: e.offset, radius: e.radius, spread: e.spread }));
  if (!vec(n)) box.n = n.name;
  if (n.type === "TEXT") box.seg = n.getStyledTextSegments(["fontName", "fontSize", "fontWeight", "letterSpacing", "fills", "textDecoration"]).map(s => [s.characters, put({ f: s.fontName, z: s.fontSize, w: s.fontWeight, l: s.letterSpacing.value ? s.letterSpacing : undefined, p: paints(s.fills)[0], d: s.textDecoration === "NONE" ? undefined : s.textDecoration })]);
  if (vec(n)) box.path = (o.strokes && n.vectorPaths ? n.vectorPaths : n.fillGeometry).map(g => [g.data.replace(/-?\d+\.\d+/g, x => +(+x).toFixed(2)), g.windingRule === "EVENODD" ? 1 : 0]);
  else if ("children" in n) box.kids = n.children.filter(c => c.visible).map(c => one(c, n, ids));
  box.o = put(o);
  return put(box);
};
// LZW로 줄여 글자로 적는다
const A64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const pack = text => {
  const s = unescape(encodeURIComponent(text)), dict = new Map(); let next = 256, bits = 9, buf = 0, have = 0, out = "", w = "";
  const emit = c => { buf = buf * 2 ** bits + c; have += bits; while (have >= 6) { const q = 2 ** (have - 6), v = Math.floor(buf / q); out += A64[v]; buf -= v * q; have -= 6; } };
  const code = x => x.length === 1 ? x.charCodeAt(0) : dict.get(x);
  for (const ch of s) {
    if (!w || dict.has(w + ch)) { w += ch; continue; }
    emit(code(w)); if (next < 65536) { dict.set(w + ch, next++); if (next > 2 ** bits && bits < 16) bits++; } w = ch;
  }
  if (w) emit(code(w)); if (have) out += A64[buf * 2 ** (6 - have)];
  return out;
};
const nodes = await Promise.all(IDS.map(id => figma.getNodeByIdAsync(id)));
if (nodes.includes(null)) return "오류: 노드 없음 " + IDS.filter((_, i) => !nodes[i]).join(", ");
let page = nodes[0]; while (page.type !== "PAGE") page = page.parent;
await figma.setCurrentPageAsync(page);
let n = nodes.length;
for (;;) {
  pool.clear();
  const screens = nodes.slice(0, n).map(s => { const ids = []; return { id: s.id, name: s.name, root: one(s, null, ids), ids: ids.map((v, i) => { const [a, b] = v.split(":"), [A, B] = (ids[i - 1] || "").split(":"); return a && a === A && b - B === 1 ? "+" : v; }).join() }; });
  const data = pack(JSON.stringify({ file: "FILE_KEY", screens, pool: [...pool.keys()].map(s => JSON.parse(s)) }));
  // 한 번에 64KB까지 돌려줄 수 있다. 넘치면 화면을 줄이고 남은 ID를 알려준다
  if (data.length < 61000) return `받음 ${n}개 (${data.length}자) / 남음: ${IDS.slice(n).join(", ") || "없음"}\n===${data}===`.padEnd(61500, "=");
  if (n === 1) return "오류: 화면 하나가 너무 큼 " + data.length;
  n = Math.max(1, Math.min(n - 1, Math.floor(n * 60000 / data.length)));
}
