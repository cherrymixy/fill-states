// 읽기 전용. 지금 Figma에 있는 화면들을 HTML과 CSS로 바꿔 돌려준다. 같은 부분은 한 번만 쓰고, 다른 부분만 상태별로 나눈다.
const FRAMES = ["원본 ID", "상태 화면 ID"];
// 누르면 바뀌는 곳. text는 버튼에 적힌 글자, 없으면 화면 아무 곳이나
const LINKS = [{ from: "상태", text: "버튼 글자", to: "상태" }];
const roots = await Promise.all(FRAMES.map(id => figma.getNodeByIdAsync(id)));
if (roots.some(r => !r)) return "오류: 노드 없음 " + FRAMES.filter((_, i) => !roots[i]);
let page = roots[0]; while (page.type !== "PAGE") page = page.parent;
await figma.setCurrentPageAsync(page);

const ids = roots.map((r, i) => i ? r.name.split(" / ").pop().trim().replace(/\s+/g, "-") : "기본"), slug = s => s.trim().replace(/\s+/g, "-");
const notes = new Set(), fonts = {}, icons = new Map(), classes = new Map();
const r2 = v => +v.toFixed(2), px = v => r2(v) + "px", esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const seen = p => Array.isArray(p) ? p.filter(q => q.visible !== false) : [];
const h2 = v => Math.round(v * 255).toString(16).padStart(2, "0");
const color = (c, o = 1) => "#" + h2(c.r) + h2(c.g) + h2(c.b) + (o < 0.999 ? h2(o) : "");
const paint = (p, n) => {
  if (p.type === "SOLID") return color(p.color, p.opacity);
  if (p.type !== "GRADIENT_LINEAR") { notes.add(`${p.type} 칠은 빠짐: ${n.name}`); return null; }
  // Figma의 그라디언트 선을 CSS 각도와 위치로 옮긴다
  const [[a, b, c], [d, e, f]] = p.gradientTransform, k = a * e - b * d, W = n.width, H = n.height;
  const at = (x, y) => [(e * (x - c) - b * (y - f)) / k * W, (a * (y - f) - d * (x - c)) / k * H];
  const [x0, y0] = at(0, 0.5), [x1, y1] = at(1, 0.5), dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
  const full = Math.abs(W * ux) + Math.abs(H * uy), start = (x0 - W / 2) * ux + (y0 - H / 2) * uy + full / 2;
  return `linear-gradient(${r2(Math.atan2(ux, -uy) * 180 / Math.PI)}deg,${p.gradientStops.map(s => `${color(s.color, s.color.a * (p.opacity ?? 1))} ${r2((start + s.position * len) / full * 100)}%`)})`;
};
const VEC = ["VECTOR", "BOOLEAN_OPERATION", "STAR", "POLYGON", "LINE"];
const plain = n => VEC.includes(n.type) || ("children" in n && n.children.length && !seen(n.fills).length && !seen(n.strokes).length && n.children.every(c => !c.visible || plain(c)));
// 아이콘은 벡터 경로 그대로 SVG로 옮기고, 같은 모양은 한 번만 쓴다
const icon = n => {
  const [[a, b, c], [d, e, f]] = n.absoluteTransform, k = a * e - b * d; let out = "";
  const walk = v => {
    if (!v.visible) return;
    if ("children" in v && v.type !== "BOOLEAN_OPERATION") return v.children.forEach(walk);
    const [[A, B, C], [D, E, F]] = v.absoluteTransform, X = C - c, Y = F - f;
    const m = [(e * A - b * D) / k, (a * D - d * A) / k, (e * B - b * E) / k, (a * E - d * B) / k, (e * X - b * Y) / k, (a * Y - d * X) / k].map(r2).join(" ");
    const fill = seen(v.fills)[0], line = seen(v.strokes)[0], geo = line && v.vectorPaths ? v.vectorPaths : v.fillGeometry;
    const path = geo.map(g => g.data.replace(/-?\d+\.\d+/g, x => r2(+x))).join(" "), rule = geo.some(g => g.windingRule === "EVENODD");
    let s = `<path d="${path}" fill="${fill && fill.type === "SOLID" ? color(fill.color, fill.opacity) : "none"}"`;
    if (rule && fill) s += ` fill-rule="evenodd"`;
    if (m !== "1 0 0 1 0 0") s += ` transform="matrix(${m})"`;
    if (line) {
      const cap = { ROUND: "round", SQUARE: "square" }[v.strokeCap], join = { ROUND: "round", BEVEL: "bevel" }[v.strokeJoin];
      s += ` stroke="${color(line.color, line.opacity)}" stroke-width="${r2(v.strokeWeight * (v.strokeAlign === "OUTSIDE" ? 2 : 1))}"` + (v.strokeAlign === "OUTSIDE" ? ` paint-order="stroke"` : "") + (cap ? ` stroke-linecap="${cap}"` : "") + (join ? ` stroke-linejoin="${join}"` : "");
    }
    out += s + (v.opacity < 1 ? ` opacity="${r2(v.opacity)}"` : "") + "/>";
  };
  walk(n);
  if (!icons.has(out)) icons.set(out, "i" + icons.size);
  return `<use href="#${icons.get(out)}"/>`;
};
const weights = { Thin: 100, ExtraLight: 200, Light: 300, Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, ExtraBold: 800, Black: 900 };
const letter = s => {
  const name = s.fontName.style.replace(/\s|Italic/g, "") || "Regular", w = weights[name] || s.fontWeight || 400, ls = s.letterSpacing;
  (fonts[s.fontName.family] ??= new Set()).add(w);
  return { "font-family": s.fontName.family, "font-weight": w, "font-size": px(s.fontSize), "letter-spacing": ls.value ? (ls.unit === "PERCENT" ? r2(ls.value / 100) + "em" : px(ls.value)) : "", color: seen(s.fills).map(p => paint(p, { name: "글자" }))[0], "text-decoration": { UNDERLINE: "underline", STRIKETHROUGH: "line-through" }[s.textDecoration], "font-style": /Italic/.test(s.fontName.style) ? "italic" : "" };
};
let mainFont;
const str = o => Object.entries(o).filter(([k, v]) => v !== undefined && v !== null && v !== "" && !(k === "font-family" && v === mainFont)).map(([k, v]) => `${k}:${k === "font-family" ? `"${v}"` : v}`).join(";");
const cls = css => { if (!classes.has(css)) classes.set(css, "c" + (classes.size + 1)); return classes.get(css); };

// 버튼 글자에서 바깥으로 나가며 칠이나 선이 있는 첫 상자를 버튼으로 본다
const go = new Map(), whole = [], shape = n => "children" in n && (seen(n.fills).length || seen(n.strokes).length);
for (const l of LINKS) {
  const i = ids.indexOf(slug(l.from)), to = slug(l.to);
  if (i < 0 || !ids.includes(to)) { notes.add(`연결 못 함: ${l.from} → ${l.to} (화면 없음)`); continue; }
  if (!l.text) { whole.push([i, to]); continue; }
  let b = roots[i].findAllWithCriteria({ types: ["TEXT"] }).filter(t => t.visible && t.characters.trim() === l.text).pop();
  while (b && b !== roots[i] && !shape(b)) b = b.parent;
  b && b !== roots[i] ? go.set(b.id, to) : notes.add(`연결 못 함: ${l.from}의 "${l.text}" (버튼 없음)`);
}
const idle = new Set();
for (const r of roots) for (const n of r.findAll(n => n.visible && shape(n) && n.cornerRadius && n.height >= 24 && n.height <= 56 && !go.has(n.id))) {
  const t = n.findAllWithCriteria({ types: ["TEXT"] }).filter(t => t.visible); if (t.length && t.length < 3) idle.add(t[0].characters);
}

const build = (n, p, i) => {
  const s = {}, auto = ["HORIZONTAL", "VERTICAL"].includes(n.layoutMode), row = p && p.layoutMode === "HORIZONTAL", flow = p && (row || p.layoutMode === "VERTICAL") && n.layoutPositioning !== "ABSOLUTE";
  const vec = p && plain(n), ghost = n.opacity < 0.01, text = n.type === "TEXT";
  if (n.rotation && !vec) notes.add("회전은 빠짐: " + n.name);
  if (p && !flow) { const a = n.absoluteBoundingBox, b = p.absoluteBoundingBox; s.position = "absolute"; s.left = px(a.x - b.x); s.top = px(a.y - b.y); }
  if (flow && p.itemSpacing < 0 && i) s[row ? "margin-left" : "margin-top"] = px(p.itemSpacing);
  for (const [k, mode, size, main] of [["width", n.layoutSizingHorizontal, n.width, row], ["height", n.layoutSizingVertical, n.height, !row]]) {
    if (flow && mode === "FILL" && !ghost) { if (main) { s.flex = "1 1 0"; s["min-" + k] = 0; } else s["align-self"] = "stretch"; }
    else if (!((mode === "HUG" && (auto || text) || text && k === "height") && p) || ghost) s[k] = px(size);
  }
  // 창이 원본보다 넓으면 바탕이 끝까지 늘어나게 한다. 부모와 폭이 같은 바탕도 함께 늘린다
  if (!p) { delete s.width; delete s.height; s["min-height"] = `max(${px(n.height)},100vh - 40px)`; }
  else if (s.position && s.width && Math.abs(n.width - p.width) < 1 && Math.abs(parseFloat(s.left)) < 1) { s.left = 0; s.width = "100%"; }
  if (ghost) return { tag: "div", css: str(s), html: "", kids: [] };
  if (n.opacity < 1) s.opacity = r2(n.opacity);
  if (vec) return { tag: "svg", css: str(s), html: icon(n), kids: [] };
  if (text) {
    const seg = n.getStyledTextSegments(["fontName", "fontSize", "fontWeight", "letterSpacing", "fills", "textDecoration"]);
    if (!seg.length) return { tag: "div", css: str(s), html: "", kids: [] };
    const first = letter(seg[0]); mainFont ??= first["font-family"]; Object.assign(s, first);
    // 줄높이는 Figma에 그려진 높이를 줄 수로 나눈 값이라 글꼴이 달라도 자리가 밀리지 않는다
    const lines = Math.max(n.characters.split("\n").length, n.textAutoResize === "WIDTH_AND_HEIGHT" ? 1 : Math.round(n.height / (seg[0].fontSize * 1.4)));
    s["line-height"] = px(n.height / lines);
    if (n.textAutoResize !== "WIDTH_AND_HEIGHT") s["white-space"] = "pre-wrap";
    s["text-align"] = { CENTER: "center", RIGHT: "right" }[n.textAlignHorizontal];
    const html = seg.map((g, k) => { const o = letter(g); for (const q in o) if (o[q] === first[q]) delete o[q]; const c = str(o); return k && c ? `<span class=${cls(c)}>${esc(g.characters)}</span>` : esc(g.characters); }).join("");
    return { tag: "div", css: str(s), html, kids: [] };
  }
  const bg = seen(n.fills).map(q => paint(q, n)).filter(Boolean).reverse();
  if (bg.length) s.background = bg.length === 1 ? bg[0] : bg.map(b => b[0] === "#" ? `linear-gradient(${b},${b})` : b).join(",");
  const radius = n.type === "ELLIPSE" ? "50%" : typeof n.cornerRadius === "number" ? (n.cornerRadius ? px(n.cornerRadius) : "") : n.topLeftRadius !== undefined ? [n.topLeftRadius, n.topRightRadius, n.bottomRightRadius, n.bottomLeftRadius].map(px).join(" ") : "";
  if (radius) s["border-radius"] = radius;
  const shadow = [], line = seen(n.strokes)[0];
  if (line && line.type === "SOLID") {
    const c = color(line.color, line.opacity), w = n.strokeWeight;
    if (typeof w === "number") { s.outline = `${px(w)} solid ${c}`; s["outline-offset"] = px({ INSIDE: -w, CENTER: -w / 2, OUTSIDE: 0 }[n.strokeAlign]); if (n.dashPattern.length) s.outline = s.outline.replace("solid", "dashed"); }
    else for (const [v, x, y] of [[n.strokeTopWeight, 0, 1], [n.strokeBottomWeight, 0, -1], [n.strokeLeftWeight, 1, 0], [n.strokeRightWeight, -1, 0]]) if (v) shadow.push(`inset ${x * v}px ${y * v}px 0 ${c}`);
  }
  for (const e of n.effects || []) if (e.visible) /SHADOW/.test(e.type) ? shadow.push(`${e.type === "INNER_SHADOW" ? "inset " : ""}${px(e.offset.x)} ${px(e.offset.y)} ${px(e.radius)} ${px(e.spread || 0)} ${color(e.color, e.color.a)}`) : e.type === "BACKGROUND_BLUR" ? s["backdrop-filter"] = `blur(${px(e.radius / 2)})` : notes.add(`${e.type} 효과는 빠짐: ${n.name}`);
  s["box-shadow"] = shadow.join(",");
  if (n.clipsContent) s.overflow = "hidden";
  if (auto) {
    s.display = "flex"; if (n.layoutMode === "VERTICAL") s["flex-direction"] = "column";
    if (n.itemSpacing > 0 && n.primaryAxisAlignItems !== "SPACE_BETWEEN") s.gap = px(n.itemSpacing);
    if (n.layoutWrap === "WRAP") { s["flex-wrap"] = "wrap"; s["row-gap"] = px(n.counterAxisSpacing || 0); }
    // 선 두께가 자리를 차지하는 설정이면 그만큼 안쪽 여백에 더한다
    const edge = line && n.strokesIncludedInLayout ? ["Top", "Right", "Bottom", "Left"].map(k => n[`stroke${k}Weight`] || 0) : [0, 0, 0, 0];
    const pad = [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft].map((v, k) => v + edge[k]); if (pad.some(Boolean)) s.padding = pad.map(px).join(" ");
    s["justify-content"] = { CENTER: "center", MAX: "flex-end", SPACE_BETWEEN: "space-between" }[n.primaryAxisAlignItems];
    s["align-items"] = { CENTER: "center", MAX: "flex-end", BASELINE: "baseline" }[n.counterAxisAlignItems] || "flex-start";
  }
  return { tag: go.has(n.id) ? "a" : "div", href: go.get(n.id), css: str(s), html: "", kids: ("children" in n ? n.children : []).filter(c => c.visible).map((c, k) => build(c, n, k)) };
};
const trees = roots.map(r => build(r, null, 0));
const own = t => t.tag + (t.href || "") + t.css + "|" + t.html, hash = t => t.hash ??= own(t) + "[" + t.kids.map(hash) + "]";
trees.forEach(hash);

// 상태끼리 합친다. 같은 자리의 내용이 다르면 m0_2처럼 보일 상태 번호를 붙인다
const sets = new Map();
const group = (list, key) => { const g = new Map(); for (const x of list) { const k = key(x); g.has(k) ? g.get(k).push(x) : g.set(k, [x]); } return [...g.values()]; };
const emit = (list, parent) => group(list, ([, t]) => own(t)).map(g => {
  const t = g[0][1], who = g.map(([i]) => i).join("_"); let c = cls(t.css);
  if (who !== parent) { sets.set("m" + who, g.map(([i]) => i)); c += " m" + who; }
  return `<${t.tag}${t.href ? ` href="#${t.href}"` : ""} class=${c.includes(" ") ? `"${c}"` : c}>${t.html}${merge(g, who)}</${t.tag}>`;
}).join("");
const merge = (g, who) => {
  const kids = g.map(([i, t]) => [i, t.kids]), n = Math.min(...kids.map(k => k[1].length)); let a = 0, z = 0;
  const same = f => new Set(kids.map(k => own(f(k[1])))).size === 1;
  if (kids.some(k => k[1].length !== n)) { while (a < n && same(k => k[a])) a++; while (z < n - a && same(k => k[k.length - 1 - z])) z++; }
  const zip = (part, from, to) => { let s = ""; for (let j = from; j < to(part[0][1]); j++) s += emit(part.map(([i, k]) => [i, k[j]]), who); return s; };
  return zip(kids, 0, () => a) + group(kids, k => k[1].length).map(p => zip(p, a, k => k.length - z)).join("") + (z ? Array.from({ length: z }, (_, j) => emit(kids.map(([i, k]) => [i, k[k.length - z + j]]), who)).join("") : "");
};
const all = trees.map((_, i) => i).join("_"), body = emit(trees.map((t, i) => [i, t]), all) + whole.map(([i, to]) => {
  sets.set("m" + i, [i]); return `<a class="whole m${i}" href="#${to}" aria-label="${to} 화면으로"></a>`;
}).join("");
const bar = `<nav>프로토타입 ${ids.map(id => `<a href="#${id}">${id.replace(/-/g, " ")}</a>`).join("")}${whole.map(([i, to]) => `<span class="m${i}">화면을 누르면 → ${to.replace(/-/g, " ")}</span>`).join("")}</nav>`;
const when = (i, box, x) => `#${ids[i]}:target~${box} ${x}` + (i ? "" : `,${box}:not(:target~${box}) ${x}`);
const hide = [...sets].flatMap(([m, on]) => ids.map((_, i) => on.includes(i) ? null : when(i, "main", "." + m)).filter(Boolean)).concat(whole.flatMap(([w]) => ids.map((_, i) => i === w ? null : when(i, "nav", ".m" + w)).filter(Boolean)));

// 글자 크기에 따라 모양이 변하는 글꼴은 그 축도 받아야 폭이 맞는다. 확인한 글꼴만 적는다
const opsz = { "Google Sans Flex": "6..144" };
const axes = (f, w) => opsz[f] ? "opsz,wght@" + w.map(v => opsz[f] + "," + v).join(";") : "wght@" + w.join(";");
const hangul = /[가-힣]/.test(body), family = [mainFont, ...(hangul ? ["Noto Sans KR"] : [])];
if (hangul) fonts["Noto Sans KR"] ??= new Set(Object.values(fonts).flatMap(w => [...w]));
const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${esc(roots[0].name)}</title>
${Object.entries(fonts).map(([f, w]) => `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${f.replace(/ /g, "+")}:${axes(f, [...w].sort())}&display=swap">`).join("\n")}
<link rel="stylesheet" href="style.css">
</head>
<body>
${ids.map(id => `<a id="${id}"></a>`).join("")}
<svg width="0" height="0" style="position:absolute">${[...icons].map(([d, id]) => `<g id="${id}">${d}</g>`).join("\n")}</svg>
${bar}
<main>${body}</main>
</body>
</html>`;
const css = `*{box-sizing:border-box}
body{margin:0;font-family:${family.map(f => `"${f}"`)},sans-serif;-webkit-font-smoothing:antialiased}
/* 상태를 바꾸는 막대. 디자인이 아니다 */
body>a{position:fixed;top:0}
nav{position:sticky;top:0;left:0;z-index:9;width:100vw;max-width:100%;height:40px;display:flex;align-items:center;gap:4px;padding:0 16px;background:#ffde59;color:#000;font:13px system-ui,sans-serif}
nav a{color:#000;text-decoration:none;padding:4px 12px;border-radius:4px}
nav a:hover{background:#0001}
nav span{margin-left:auto}
${ids.map((_, i) => when(i, "nav", `a:nth-of-type(${i + 1})`)).join(",\n")}{background:#000;color:#fff}
main{position:relative;min-width:${px(roots[0].width)}}
main a{color:inherit;text-decoration:none}
main .whole{position:absolute;inset:0}
main div,main svg,main a:not(.whole){position:relative;flex:none;white-space:pre}
main svg{display:block;overflow:visible}
${[...classes].map(([c, n]) => `main .${n}{${c}}`).join("\n")}
${hide.join(",\n")}{display:none}`;
return `===index.html===\n${html}\n===style.css===\n${css}\n===끝===\n상태: ${ids.join(", ")}\n빠진 것: ${[...notes].join(", ") || "없음"}\n연결하지 않은 버튼: ${[...idle].join(", ") || "없음"}`;
