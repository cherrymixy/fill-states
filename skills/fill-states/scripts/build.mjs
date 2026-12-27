// dump.js 결과와 연결표로 프로토타입을 만든다. 라이브러리 없이 node만 쓴다.
// node build.mjs 버튼 [결과 파일...]            화면마다 누를 수 있는 곳을 보여준다
// node build.mjs 만들기 [연결표] [폴더] [결과 파일...]
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const unpack = file => {
  const m = fs.readFileSync(file, "utf8").match(/===([\w-]{100,})===/), A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  if (!m) throw Error("dump.js 결과가 아님: " + file);
  const dict = Array.from({ length: 256 }, (_, c) => String.fromCharCode(c)), out = [], total = m[1].length * 6;
  let buf = 0, have = 0, k = 0, used = 0, prev = null;
  for (let i = 0; ; i++) {
    let bits = 9; while (256 + i > 2 ** bits && bits < 16) bits++;
    if ((used += bits) > total) break;
    while (have < bits) { buf = buf * 64 + A.indexOf(m[1][k++]); have += 6; }
    const q = 2 ** (have - bits), c = Math.floor(buf / q), s = c < dict.length ? dict[c] : prev + prev[0]; buf -= c * q; have -= bits; out.push(s);
    if (prev !== null && dict.length < 65536) dict.push(prev + s[0]); prev = s;
  }
  return JSON.parse(Buffer.from(out.join(""), "latin1").toString("utf8"));
};

// 화면을 나무 모양으로 되돌린다. ax, ay는 화면 왼쪽 위에서 잰 자리
const load = files => {
  const all = new Map(); let key;
  for (const f of files) {
    const d = unpack(f); key = d.file;
    for (const s of d.screens) {
      const ids = []; s.ids.split(",").forEach((v, i) => { if (v !== "+") return ids.push(v); const [a, b] = ids[i - 1].split(":"); ids.push(a + ":" + (+b + 1)); });
      let k = 0;
      const grow = (i, up) => {
        const b = d.pool[i], n = { ...d.pool[b.o], w: b.w, h: b.h, x: b.x || 0, y: b.y || 0, m: b.m, name: b.n || "", path: b.path, id: ids[k++], up };
        n.ax = up ? up.ax + n.x : 0; n.ay = up ? up.ay + n.y : 0;
        if (b.seg) { n.seg = b.seg.map(([t, z]) => ({ t, ...d.pool[z] })); n.text = n.seg.map(g => g.t).join(""); }
        n.kids = (b.kids || []).map(c => grow(c, n));
        return n;
      };
      all.set(s.id, { id: s.id, name: s.name, root: grow(s.root, null) });
    }
  }
  return { all, key };
};
const color = c => "#" + (c.endsWith("ff") ? c.slice(0, 6) : c);
const walk = (n, f) => { f(n); n.kids.forEach(k => walk(k, f)); };
const list = (n, ok) => { const out = []; walk(n, k => ok(k) && out.push(k)); return out; };
const texts = n => list(n, k => k.text && k.text.trim());
const label = n => texts(n).map(t => t.text.replace(/\s+/g, " ").trim()).join(" ");
const shape = n => !n.text && (n.fills || n.strokes) && n.kids.length;
const near = (a, b) => Math.abs(a.ax - b.ax) + Math.abs(a.ay - b.ay);
const plain = n => !!n.path || (n.kids.length && !n.text && !n.fills && !n.strokes && n.kids.every(plain));
// 글자에서 바깥으로 나가며 그 글자의 버튼을 찾는다
const button = t => {
  let best = t;
  for (let p = t.up; p && p.up && p.h <= 72; p = p.up) {
    const alone = texts(p).length === 1;
    if (!alone && !(shape(p) && texts(p).length < 4 && !shape(best))) break;
    if (shape(best) && !shape(p)) break;
    best = p;
  }
  return best;
};

const [, , mode, ...args] = process.argv;
if (mode === "버튼") {
  const { all } = load(args), top = s => s.name.split(" / ")[0];
  const spots = s => {
    const got = [], add = (n, kind) => got.push({ n, l: label(n).slice(0, 40) || n.name, kind });
    const look = (n, free) => {
      const T = texts(n), sib = n.up ? n.up.kids : [];
      // 같은 모양이 세로로 셋 이상이면 줄이다. 첫 줄만 적는다
      const same = sib.filter(k => k.type === n.type && k.w === n.w && Math.abs(k.h - n.h) < 2 && k.x === n.x);
      if (same.length > 2 && n.w > 200 && n.h >= 32 && T.length > 1) { if (same[0] !== n) return; add(n, `줄 ${same.length}개, 첫 줄: `); }
      else if (n.up && free && !n.text && n.id && !plain(n) && !T.length && Math.max(n.w, n.h) <= 48 && Math.min(n.w, n.h) >= 12) return add(n, "아이콘: ");
      else if (n.up && free && n.id && n.kids.length && plain(n) && Math.max(n.w, n.h) <= 48 && Math.min(n.w, n.h) >= 12) return add(n, "아이콘: ");
      else if (n.up && shape(n) && n.h >= 20 && n.h <= 72 && n.w <= 420 && T.length && T.length < 4) { add(n, ""); free = false; }
      else if (n.up && free && T.length === 1 && n.h < 56 && ((n.text && n.seg.some(g => g.d)) || (sib.length > 2 && sib.every(k => k.h < 56 && texts(k).length < 2)))) return add(n, "글자: ");
      n.kids.forEach(k => look(k, free));
    };
    look(s.root, true); return got;
  };
  for (const s of all.values()) {
    const base = [...all.values()].filter(o => o !== s && s.name.startsWith(o.name)).sort((a, b) => b.name.length - a.name.length)[0], known = base ? spots(base) : [];
    const fresh = spots(s).filter(a => !known.some(b => a.l === b.l && near(a.n, b.n) < 8));
    console.log(`## ${s.id} ${s.name}${base ? ` (${base.id}에 없는 것만)` : ""}\n${fresh.map(a => `#${a.n.id} ${a.kind}${a.l}`).join("\n") || "없음"}\n`);
  }
  process.exit();
}

// ── 연결표 읽기 ──
const [table, out, ...files] = args, { all, key } = load(files), warn = [];
const menus = [], common = { links: [] }; let menu, block;
for (const line of fs.readFileSync(table, "utf8").split("\n")) {
  let m;
  if (m = line.match(/^## (.+)/)) { menu = m[1].trim() === "모든 메뉴" ? common : (menus.push({ name: m[1].trim(), blocks: [], links: [] }), menus.at(-1)); block = menu; }
  else if (!menu) continue;
  else if (m = line.match(/^- 들어오면:? *(\d+:\d+)/)) menu.enter = m[1];
  else if (m = line.match(/^- ((?:\d+:\d+(?:, *)?)+) ?(.*)/)) { block = { ids: m[1].split(/, */).filter(Boolean), links: [] }; if (menu.blocks) menu.blocks.push(block); }
  else if (m = line.match(/^- 알림 모양:? *(\d+:\d+)/)) common.toast = m[1];
  else if (m = line.match(/^ *- (닫힘|오류|(\d+(?:\.\d+)?)초 뒤) → (.+)/)) block.links.push({ kind: m[2] ? "after" : m[1] === "닫힘" ? "close" : "error", sec: +m[2], to: m[3].match(/\d+:\d+/g) || [] });
  else if (m = line.match(/^ *- 칸 (#\d+:\d+|".*?") = ([^|]+)(.*)/)) { const r = m[3].split("|").map(s => s.trim()).filter(Boolean); block.links.push({ kind: "field", at: m[1], name: m[2].trim(), hint: r.includes("힌트"), typed: r.find(s => /^입력하면/.test(s))?.match(/\d+:\d+/)?.[0], none: r.find(s => /^없으면/.test(s))?.match(/\d+:\d+/)?.[0], rules: r.filter(s => s !== "힌트" && !/^(입력하면|없으면)/.test(s)) }); }
  else if (m = line.match(/^ *- (모두 )?(#\d+:\d+|".*?") → (\d+:\d+)(.*)/)) block.links.push({ kind: "go", every: !!m[1], at: m[2], to: m[3], bad: m[4].match(/틀리면 (\d+:\d+)/)?.[1], busy: m[4].match(/처리 중 "(.+?)"/)?.[1], toast: m[4].match(/알림 "(.+?)"/)?.[1] });
  else if (/→|^ *- 칸/.test(line)) warn.push("읽지 못한 줄: " + line.trim());
}
const where = new Map(), slug = s => s.trim().replace(/[\s/#?%&"<>]+/g, "-");
menus.forEach((m, i) => {
  m.ids = [...new Set(m.blocks.flatMap(b => b.ids))].filter(id => all.has(id) || warn.push(`화면 없음: ${id}`) * 0);
  m.base = m.ids[0]; m.file = i ? slug(m.name) + ".html" : "index.html";
  const used = new Set(), first = all.get(m.base).name.split("/").map(s => s.trim());
  for (const id of m.ids) {
    const part = all.get(id).name.split("/").map(s => s.trim()).filter((p, j) => p !== first[j]).join("-");
    let s = id === m.base ? "기본" : slug(part) || "화면"; while (used.has(s)) s += "-2"; used.add(s); where.set(id, { m, s });
  }
});
for (const m of menus) if (m.enter && !where.has(m.enter)) { warn.push(`들어오면 화면 없음: ${m.enter}`); m.enter = null; }
// back: 창을 닫고 돌아가는 길이면 로딩을 다시 보여주지 않는다
const href = (id, from, back) => { const w = where.get(id); if (!w) { warn.push(`갈 곳이 연결표에 없음: ${id}`); return null; } return w.m === from ? "#" + w.s : encodeURI(w.m.file) + (id === w.m.base && !back ? "" : "#" + w.s); };

// 연결표의 한 줄이 가리키는 곳을 화면에서 찾는다. 다른 화면에서 고른 ID면 같은 자리의 같은 것을 찾는다
const home = new Map(); for (const s of all.values()) walk(s.root, n => n.id && home.set(n.id, n));
const find = (s, at, first) => {
  if (at[0] === "#") {
    const src = home.get(at.slice(1)); if (!src) return null;
    if (list(s.root, n => n === src).length) return src;
    const l = label(src), like = list(s.root, n => n.type === src.type && near(n, src) <= 4 && (n.text ? src.text : Math.abs(n.w - src.w) < 40));
    const same = like.filter(n => n.name === src.name || label(n) === l).at(-1) || (src.text && like.at(-1));
    if (same) return same;
    const twins = list(s.root, n => n.type === src.type && n.name === src.name && label(n) === l && n.w === src.w && n.h === src.h);
    return twins.length === 1 ? twins[0] : null;
  }
  const want = at.slice(1, -1).trim(), hit = texts(s.root).filter(t => t.text.replace(/\s+/g, " ").trim() === want);
  return hit.at(-1) || (first && first !== s ? (t => t && texts(s.root).filter(k => near(k, t) <= 4).at(-1))(find(first, at)) : null);
};
const screens = new Map();
for (const m of menus) for (const id of m.ids) {
  const s = all.get(id), info = { go: new Map(), field: new Map(), box: new Set(), errors: [] };
  const rows = [[common.links], [m.blocks.find(b => b.ids[0] === m.base)?.links || [], all.get(m.base)], ...m.blocks.filter(b => b.ids.includes(id) && b.ids[0] !== m.base).map(b => [b.links, all.get(b.ids[0]), 1])];
  const loading = rows.flatMap(r => r[2] ? r[0] : []).some(l => l.kind === "after" && l.sec < 2);
  for (const [links, first, own] of rows) for (const l of links) {
    if (loading && !own && links !== common.links) continue; // 불러오는 동안에는 메뉴만 눌린다
    if (l.kind === "close" && (own || id === m.base)) info.close = l.to[0];
    else if (l.kind === "after" && (own || id === m.base)) info.after = [l.sec * 1000, l.to[0]];
    else if (l.kind === "error" && (own || id === m.base)) info.errors.push(...l.to);
    else if (l.kind === "go") {
      const n = find(s, l.at, first); if (!n) { if (own || (id === m.base && links !== common.links)) warn.push(`못 찾음: ${where.get(id).m.name}/${where.get(id).s} ${l.at}`); continue; }
      const b = n.text ? button(n) : n; if (l.to === id && !l.bad) { info.go.delete(b); continue; }
      const put = k => info.go.set(k, { ...l, anchor: l.every ? b : null });
      if (l.every) list(s.root, k => k.type === b.type && k.w === b.w && Math.abs(k.h - b.h) < 2 && (k.ax === b.ax || k.ay === b.ay) && k.name.split("/")[0] === b.name.split("/")[0]).forEach(put); else { put(b); if (!own && l.at[0] === '"') for (const t of texts(s.root)) if (t.text.trim() === l.at.slice(1, -1) && shape(button(t))) put(button(t)); }
    } else if (l.kind === "field") {
      const word = k => k && !k.text ? texts(k)[0] : k, n = word(find(s, l.at, first)); if (!n) { if (own || id === m.base) info.lost = [...(info.lost || []), l]; continue; }
      const src = first && word(find(first, l.at)), other = src && src.text !== n.text, hint = l.hint ? !other || src.seg[0].p === n.seg[0].p : other;
      info.field.set(n, { ...l, hint, home: first ? first.id : id }); let b = n.up; while (b && b.up && !shape(b)) b = b.up; if (b && b.up && b.h < 200) info.box.add(b);
    }
  }
  for (const l of info.lost || []) if (![...info.field.values()].some(f => f.name === l.name)) warn.push(`칸을 못 찾음: ${where.get(id).m.name}/${where.get(id).s} ${l.at}`);
  screens.set(id, info);
}
// 창: 닫으면 돌아가는 화면에 없는 것
const over = id => { const seen = new Set(); let c = id; for (;;) { const i = screens.get(c), next = i && (i.close || (i.after && c === id && i.after[0] >= 2000 ? i.after[1] : null)); if (!next || !screens.has(next)) return c; if (seen.has(next)) return where.get(id).m.base; seen.add(next); c = next; } };
const sig = n => n.sig ??= JSON.stringify([n.type, n.name, n.w, n.h, n.text, n.fills, n.opacity, n.kids.map(sig)]);
for (const [id, info] of screens) {
  info.win = new Set(); const b = over(id); if (b === id) continue;
  const R = all.get(id).root, full = n => n.w * n.h > R.w * R.h * 0.85;
  const diff = (n, c) => {
    const left = new Set(c ? c.kids.map(sig) : []);
    for (const k of n.kids) {
      if (left.has(sig(k))) continue;
      const twin = c && c.kids.find(o => o.name === k.name && o.type === k.type && near(o, k) < 2 && Math.abs(o.w - k.w) < 2);
      if (twin) diff(k, twin); else if (full(k)) { info.dim = true; diff(k, null); } else if (!k.text && k.w > 80 && k.h > 24) info.win.add(k);
    }
  };
  diff(R, all.get(b).root);
}

// 안내 글자가 적힌 칸에 글자를 치면 값이 적힌 칸의 색을 쓴다
const inks = {}; for (const i of screens.values()) for (const [n, f] of i.field) if (!f.hint && typeof n.seg[0].p === "string") inks[f.name] ??= inks[""] ??= color(n.seg[0].p);

// ── HTML과 CSS로 바꾸기 ──
const classes = new Map(), fonts = {}, lost = new Set(); let mainFont;
const r2 = v => +(+v).toFixed(2), px = v => r2(v) + "px", esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
// 그라데이션의 시작점과 끝점
const ends = (p, n) => {
  const [[a, b, c], [d, e, f]] = p.m.map(r => r.map(Number)), k = a * e - b * d;
  return [0, 1].flatMap(x => [(e * (x - c) - b * (0.5 - f)) / k * n.w, (a * (0.5 - f) - d * (x - c)) / k * n.h]);
};
const paint = (p, n) => {
  if (typeof p === "string") return color(p);
  if (p.t !== "GRADIENT_LINEAR") { lost.add(`${p.t === "IMAGE" ? "사진" : p.t} (${n.name})`); return null; }
  const W = n.w, H = n.h, [x0, y0, x1, y1] = ends(p, n), dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
  const full = Math.abs(W * ux) + Math.abs(H * uy), start = (x0 - W / 2) * ux + (y0 - H / 2) * uy + full / 2;
  return `linear-gradient(${r2(Math.atan2(ux, -uy) * 180 / Math.PI)}deg,${p.s.map(([o, c]) => `${color(c)} ${r2((start + o * len) / full * 100)}%`)})`;
};
const mul = ([a, b, c, d, e, f], [A, B, C, D, E, F]) => [a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f];
const grads = new Map();
const icon = (n, icons) => {
  let svg = "", defs = "";
  const ink = (p, v) => {
    if (typeof p === "string" || !p) return p ? color(p) : "none";
    if (p.t !== "GRADIENT_LINEAR") { lost.add(`${p.t === "IMAGE" ? "사진" : p.t} (${v.n || n.n || "그림"})`); return "none"; }
    const [x1, y1, x2, y2] = ends(p, v).map(r2), g = `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" gradientUnits="userSpaceOnUse">${p.s.map(([o, c]) => `<stop offset="${r2(o)}" stop-color="${color(c)}"/>`).join("")}`;
    if (!grads.has(g)) grads.set(g, "g" + grads.size); if (!defs.includes(`id="${grads.get(g)}"`)) defs += `<linearGradient id="${grads.get(g)}" ${g}</linearGradient>`; return `url(#${grads.get(g)})`;
  };
  const go = (v, m) => {
    if (!v.path) return v.kids.forEach(k => go(k, mul(m, [...(k.m || [1, 0, 0, 1]).map(Number), k.x, k.y])));
    const fill = v.fills?.[0], line = v.strokes?.[0], t = m.map(r2).join(" ");
    let s = `<path d="${v.path.map(p => p[0]).join(" ")}" fill="${ink(fill, v)}"`;
    if (fill && v.path.some(p => p[1])) s += ` fill-rule="evenodd"`;
    if (t !== "1 0 0 1 0 0") s += ` transform="matrix(${t})"`;
    if (typeof line === "string") {
      const cap = { ROUND: "round", SQUARE: "square" }[v.strokeCap], join = { ROUND: "round", BEVEL: "bevel" }[v.strokeJoin], outer = v.strokeAlign === "OUTSIDE";
      s += ` stroke="${color(line)}" stroke-width="${r2(v.strokeWeight * (outer ? 2 : 1))}"` + (outer ? ` paint-order="stroke"` : "") + (cap ? ` stroke-linecap="${cap}"` : "") + (join ? ` stroke-linejoin="${join}"` : "");
    }
    svg += s + (v.opacity < 1 ? ` opacity="${r2(v.opacity)}"` : "") + "/>";
  };
  go(n, [1, 0, 0, 1, 0, 0]); svg = defs + svg;
  if (!icons.has(svg)) icons.set(svg, "i" + icons.size);
  return `<use href="#${icons.get(svg)}"/>`;
};
const weights = { Thin: 100, ExtraLight: 200, Light: 300, Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, ExtraBold: 800, Black: 900 };
const letter = g => {
  const w = weights[g.f.style.replace(/\s|Italic/g, "") || "Regular"] || g.w || 400; (fonts[g.f.family] ??= new Set()).add(w);
  return { "font-family": g.f.family, "font-weight": w, "font-size": px(g.z), "letter-spacing": g.l ? (g.l.unit === "PERCENT" ? r2(g.l.value / 100) + "em" : px(g.l.value)) : "", color: g.p ? paint(g.p, { name: "글자", w: 1, h: 1 }) : "", "text-decoration": { UNDERLINE: "underline", STRIKETHROUGH: "line-through" }[g.d], "font-style": /Italic/.test(g.f.style) ? "italic" : "" };
};
const str = o => Object.entries(o).filter(([k, v]) => v !== undefined && v !== null && v !== "" && !(k === "font-family" && v === mainFont)).map(([k, v]) => `${k}:${k === "font-family" ? `"${v}"` : v}`).join(";");
const cls = css => { if (!classes.has(css)) classes.set(css, "c" + (classes.size + 1)); return classes.get(css); };

const build = (n, i, info, m, icons) => {
  const p = n.up, s = {}, auto = ["HORIZONTAL", "VERTICAL"].includes(n.layoutMode), row = p && p.layoutMode === "HORIZONTAL", flow = p && (row || p.layoutMode === "VERTICAL") && n.layoutPositioning !== "ABSOLUTE";
  const vec = p && plain(n), ghost = n.opacity !== undefined && n.opacity < 0.01, a = {};
  if (n.m && !vec) { s.transform = `matrix(${n.m.map(r2)},0,0)`; s["transform-origin"] = "0 0"; }
  if (p && !flow) { s.position = "absolute"; s.left = px(n.x); s.top = px(n.y); }
  if (flow && p.itemSpacing < 0 && i) s[row ? "margin-left" : "margin-top"] = px(p.itemSpacing);
  for (const [k, mode, size, main] of [["width", n.layoutSizingHorizontal, n.w, row], ["height", n.layoutSizingVertical, n.h, !row]]) {
    if (flow && mode === "FILL" && !ghost) { if (main) { s.flex = "1 1 0"; s["min-" + k] = 0; } else s["align-self"] = "stretch"; }
    else if (!((mode === "HUG" && (auto && !vec || n.seg) || n.seg && k === "height") && p) || ghost) s[k] = px(size);
  }
  for (const k of ["minWidth", "maxWidth", "minHeight", "maxHeight"]) if (p && n[k]) s[k.replace(/[WH]/, c => "-" + c.toLowerCase())] = px(n[k]);
  // 창이 원본보다 넓으면 바탕이 끝까지 늘어나게 한다
  if (!p) { delete s.width; delete s.height; s["min-height"] = `max(${px(n.h)},100vh)`; }
  else if (s.position && s.width && Math.abs(n.w - p.w) < 1 && Math.abs(n.x) < 1) { s.left = 0; s.width = "100%"; }
  // 화면 전체를 덮는 어두운 막은 창이 길어도 끝까지 덮는다
  if (p && !p.up && info.dim && s.position && s.height && n.h >= p.h - 1) s.height = "100%";
  const go = info.go.get(n);
  if (go) { const h = href(go.to, m, go.to === info.close); if (h) a.href = h; if (go.bad) a["data-bad"] = href(go.bad, m); if (go.busy) a["data-busy"] = go.busy; if (go.toast) a["data-toast"] = go.toast; if (go.anchor) a["data-row"] = go.anchor === n ? "1" : "0"; }
  if (info.win.has(n)) a["data-win"] = info.dim ? "창" : info.after?.[0] >= 2000 ? "알림" : "목록";
  if (info.box.has(n)) a["data-box"] = "";
  const done = (tag, html, kids = []) => ({ tag, a, css: str(s), html, kids });
  if (ghost) return done("div", "");
  if (n.opacity < 1) s.opacity = r2(n.opacity);
  if (vec) return a.href ? { tag: "a", a, css: str(s), html: "", kids: [{ tag: "svg", a: {}, css: "width:100%;height:100%", html: icon(n, icons), kids: [] }] } : done("svg", icon(n, icons));
  if (n.seg) {
    if (!n.text) return done("div", "");
    const first = letter(n.seg[0]); mainFont ??= first["font-family"]; Object.assign(s, first);
    // 줄높이는 Figma에 그려진 높이를 줄 수로 나눈 값이라 글꼴이 달라도 자리가 밀리지 않는다
    const lines = Math.max(n.text.split("\n").length, n.textAutoResize === "WIDTH_AND_HEIGHT" ? 1 : Math.round(n.h / (n.seg[0].z * 1.4)));
    s["line-height"] = px(n.h / lines); if (n.textAutoResize !== "WIDTH_AND_HEIGHT") s["white-space"] = "pre-wrap";
    s["text-align"] = { CENTER: "center", RIGHT: "right" }[n.textAlignHorizontal];
    const f = info.field.get(n);
    if (f) {
      if (f.hint) { const c = inks[f.name] || inks[""]; if (c) a["data-ink"] = c; a.placeholder = n.text; } else a.value = n.text;
      a["data-field"] = f.name; a["aria-label"] = f.name; if (f.rules.length) a["data-rule"] = f.rules.join("|"); if (f.typed) a["data-typed"] = href(f.typed, m); if (f.typed) a["data-home"] = href(f.home, m); if (f.none) a["data-none"] = href(f.none, m);
      if (/비밀번호/.test(f.name)) a.type = "password";
      s.height = px(n.h); if (!s.flex && !s["align-self"]) { s["min-width"] = px(n.w); delete s.width; }
      return done("input", "");
    }
    return done(a.href ? "a" : "div", n.seg.map((g, k) => { const o = letter(g); for (const q in o) if (o[q] === first[q]) delete o[q]; const c = str(o); return k && c ? `<span class=${cls(c)}>${esc(g.t)}</span>` : esc(g.t); }).join(""));
  }
  const bg = (n.fills || []).map(q => paint(q, n)).filter(Boolean).reverse();
  if (bg.length) s.background = bg.length === 1 ? bg[0] : bg.map(b => b[0] === "#" ? `linear-gradient(${b},${b})` : b).join(",");
  const radius = n.type === "ELLIPSE" ? "50%" : n.cornerRadius ? px(n.cornerRadius) : ["topLeft", "topRight", "bottomRight", "bottomLeft"].some(k => n[k + "Radius"]) ? ["topLeft", "topRight", "bottomRight", "bottomLeft"].map(k => px(n[k + "Radius"] || 0)).join(" ") : "";
  if (radius) s["border-radius"] = radius;
  const shadow = [], line = n.strokes?.[0], side = ["Top", "Right", "Bottom", "Left"].map(k => n.strokeWeight ?? n[`stroke${k}Weight`] ?? 0);
  if (typeof line === "string") {
    const c = color(line), w = n.strokeWeight;
    if (w) { s.outline = `${px(w)} ${n.dashPattern ? "dashed" : "solid"} ${c}`; s["outline-offset"] = px({ CENTER: -w / 2, OUTSIDE: 0 }[n.strokeAlign] ?? -w); }
    else [[0, 1], [-1, 0], [0, -1], [1, 0]].forEach(([x, y], k) => side[k] && shadow.push(`inset ${x * side[k]}px ${y * side[k]}px 0 ${c}`));
  }
  for (const e of n.effects || []) /SHADOW/.test(e.type) ? shadow.push(`${e.type === "INNER_SHADOW" ? "inset " : ""}${px(e.offset.x)} ${px(e.offset.y)} ${px(e.radius)} ${px(e.spread || 0)} ${color(e.color)}`) : e.type === "BACKGROUND_BLUR" ? s["backdrop-filter"] = `blur(${px(e.radius / 2)})` : lost.add(`${e.type} (${n.name})`);
  s["box-shadow"] = shadow.join(","); if (n.clipsContent) s.overflow = "hidden";
  if (auto) {
    s.display = "flex"; if (n.layoutMode === "VERTICAL") s["flex-direction"] = "column";
    if (n.itemSpacing > 0 && n.primaryAxisAlignItems !== "SPACE_BETWEEN") s.gap = px(n.itemSpacing);
    if (n.layoutWrap === "WRAP") { s["flex-wrap"] = "wrap"; s["row-gap"] = px(n.counterAxisSpacing || 0); }
    // 선 두께가 자리를 차지하는 설정이면 그만큼 안쪽 여백에 더한다
    const pad = ["Top", "Right", "Bottom", "Left"].map((k, j) => (n["padding" + k] || 0) + (line && n.strokesIncludedInLayout ? side[j] : 0)); if (pad.some(Boolean)) s.padding = pad.map(px).join(" ");
    s["justify-content"] = { CENTER: "center", MAX: "flex-end", SPACE_BETWEEN: "space-between" }[n.primaryAxisAlignItems];
    s["align-items"] = { CENTER: "center", MAX: "flex-end", BASELINE: "baseline" }[n.counterAxisAlignItems] || "flex-start";
  }
  return done(a.href ? "a" : "div", "", n.kids.map((c, k) => build(c, k, info, m, icons)));
};

const pages = menus.filter(m => m.ids.length).map(m => {
  const icons = new Map(), trees = m.ids.map(id => build(all.get(id).root, 0, screens.get(id), m, icons));
  // 알림: 파일의 견본에서 아이콘과 글자만 쓴다
  const sample = common.toast && home.get(common.toast); let toast = "";
  if (sample) {
    const keep = sample.kids; sample.kids = keep.filter(k => !shape(k));
    const t = build(sample, 0, { go: new Map(), win: new Set(), box: new Set(), field: new Map() }, m, icons); sample.kids = keep;
    const put = t => `<${t.tag} class=${cls(t.css)}>${t.html && t.tag === "div" ? "<span></span>" : t.html}${t.kids.map(put).join("")}</${t.tag}>`;
    toast = `<template id="toast"><div role="status" style="position:fixed;left:50%;bottom:32px;transform:translateX(-50%)">${put(t)}</div></template>\n`;
  } else if (common.toast) warn.push("알림 모양을 못 찾음: " + common.toast);
  // a 안에 a가 있으면 HTML이 깨진다. 바깥 것을 스크립트로 여는 div로 바꾼다
  const nest = t => { const has = t.kids.map(nest).some(Boolean); if (has && t.tag === "a") { t.tag = "div"; t.a["data-href"] = t.a.href; t.a.role = "link"; delete t.a.href; } return has || t.tag === "a" || t.tag === "input"; };
  trees.forEach(nest);
  const own = t => t.own ??= t.tag + JSON.stringify(t.a) + t.css + "|" + t.html;
  const group = (items, k) => { const g = new Map(); for (const x of items) g.has(k(x)) ? g.get(k(x)).push(x) : g.set(k(x), [x]); return [...g.values()]; };
  // 화면끼리 합친다. 어떤 화면에만 있는 것에는 data-s로 화면 번호를 붙인다
  const emit = (items, who0) => group(items, ([, t]) => own(t)).map(g => {
    const t = g[0][1], who = g.map(([i]) => i).join(" "), at = Object.entries(t.a).filter(([, v]) => v !== null).map(([k, v]) => ` ${k}="${esc(String(v))}"`).join("") + (who !== who0 ? ` data-s="${who}"` : "");
    return `<${t.tag} class=${cls(t.css)}${at}>` + (t.tag === "input" ? "" : `${t.html}${merge(g, who)}</${t.tag}>`);
  }).join("");
  const merge = (g, who) => {
    const kids = g.map(([i, t]) => [i, t.kids]), n = Math.min(...kids.map(k => k[1].length)); let a = 0, z = 0;
    const same = f => new Set(kids.map(k => own(f(k[1])))).size === 1;
    if (kids.some(k => k[1].length !== n)) { while (a < n && same(k => k[a])) a++; while (z < n - a && same(k => k[k.length - 1 - z])) z++; }
    const zip = (part, from, to) => { let s = ""; for (let j = from; j < to(part[0][1]); j++) s += emit(part.map(([i, k]) => [i, k[j]]), who); return s; };
    return zip(kids, 0, () => a) + group(kids, k => k[1].length).map(q => zip(q, a, k => k.length - z)).join("") + Array.from({ length: z }, (_, j) => emit(kids.map(([i, k]) => [i, k[k.length - z + j]]), who)).join("");
  };
  const body = emit(trees.map((t, i) => [i, t]), trees.map((_, i) => i).join(" "));
  const conf = m.ids.map(id => { const i = screens.get(id), w = where.get(id); return { id: w.s, close: i.close && href(i.close, m, 1), after: i.after && [i.after[0], href(i.after[1], m, 1)], errors: i.errors.length ? i.errors.map(e => [where.get(e)?.s.replace(/-/g, " ") || e, href(e, m)]) : undefined }; });
  return { m, body, toast, icons, conf, width: all.get(m.base).root.w };
});
const opsz = { "Google Sans Flex": "6..144" }; // 글자 크기에 따라 모양이 변하는 글꼴. 확인한 것만 적는다
// 태그 안의 이름표는 빼고 보이는 글자만 본다
const ko = pages.some(p => /[가-힣]/.test(p.body.replace(/<[^>]*>/g, "")));
if (ko) fonts["Noto Sans KR"] ??= new Set(Object.values(fonts).flatMap(w => [...w]));
const fontLinks = Object.entries(fonts).map(([f, w]) => { const l = [...w].sort(); return `https://fonts.googleapis.com/css2?family=${f.replace(/ /g, "+")}:${opsz[f] ? "opsz,wght@" + l.map(v => opsz[f] + "," + v).join(";") : "wght@" + l.join(";")}&display=swap`; });
const okFonts = await Promise.all(fontLinks.map(u => fetch(u).then(r => r.status === 200, () => true)));
fontLinks.forEach((u, i) => okFonts[i] || warn.push("Google Fonts에 없는 글꼴이라 기본 글꼴로 보임: " + Object.keys(fonts)[i]));

fs.mkdirSync(out, { recursive: true });
for (const { m, body, toast, icons, conf, width } of pages) fs.writeFileSync(path.join(out, m.file), `<!DOCTYPE html>
<html lang="${ko ? "ko" : "en"}">
<head>
<meta charset="utf-8">
<title>${esc(m.name)}</title>
${fontLinks.filter((_, i) => okFonts[i]).map(u => `<link rel="stylesheet" href="${u}">`).join("\n")}
<link rel="stylesheet" href="style.css">
</head>
<body>
<svg width="0" height="0" style="position:absolute">${[...icons].map(([d, id]) => `<g id="${id}">${d}</g>`).join("\n")}</svg>
<main style="min-width:${px(width)}" hidden>${body}</main>
${toast}<script>const SCREENS = ${JSON.stringify(conf)}, ENTER = ${JSON.stringify(where.get(m.enter || m.base).s)};</script>
<script src="script.js"></script>
</body>
</html>
`);
fs.writeFileSync(path.join(out, "style.css"), `*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;font-family:${[mainFont, "Noto Sans KR"].map(f => `"${f}"`)},sans-serif;-webkit-font-smoothing:antialiased}
main{position:relative}
main a,main [data-href]{color:inherit;text-decoration:none;cursor:pointer}
main div,main svg,main a,main input{position:relative;flex:none;white-space:pre}
main svg{display:block;overflow:visible}
main input{border:0;padding:0;margin:0;background:none;outline:0;font-family:inherit;field-sizing:content;max-width:100%}
main input::placeholder{color:inherit;opacity:1}
/* 일부러 만들 수 없는 오류를 여는 버튼. 디자인이 아니다 */
#errors{position:fixed;right:16px;bottom:16px;z-index:9;font:13px system-ui,sans-serif;color:#fff}
#errors summary{list-style:none;cursor:pointer;margin-left:auto;width:max-content;padding:6px 12px;border-radius:6px;background:#0009}
#errors a{display:block;padding:8px 12px;color:#fff;text-decoration:none;background:#000c}
#errors a:hover{background:#000}
${[...classes].map(([c, n]) => `main .${n}{${c}}`).join("\n")}
`);
fs.copyFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "script.js"), path.join(out, "script.js"));

// ── 알림 ──
const reach = new Set(), todo = [menus[0].enter || menus[0].base], errs = new Set([...screens.values()].flatMap(i => i.errors));
const next = id => { const i = screens.get(id); return i ? [...[...i.go.values()].flatMap(g => [g.to, g.bad]), i.close, i.after?.[1], ...i.errors, ...[...i.field.values()].flatMap(f => [f.typed, f.none])] : []; };
while (todo.length) { const id = todo.pop(); if (!id || reach.has(id) || !where.has(id)) continue; reach.add(id); todo.push(...next(id)); const w = where.get(id).m; if (id === w.base && w.enter) todo.push(w.enter); }
const say = (t, l) => console.log(`${t}: ${[...new Set(l)].join(", ") || "없음"}`), title = id => { const w = where.get(id); return `${w.m.name}/${w.s}`; };
console.log(`만듦: ${out} (${pages.map(p => p.m.file).join(", ")}) 화면 ${screens.size}개`);
say("오류 버튼으로 여는 화면", [...errs].filter(id => where.has(id)).map(title));
say("버튼으로 갈 수 없는 화면", [...screens.keys()].filter(id => !reach.has(id)).map(id => `${title(id)} → ${href(id)}`));
say("나갈 곳이 없는 화면", [...screens.keys()].filter(id => !next(id).some(Boolean)).map(title));
for (const m of menus) {
  const idle = new Set();
  for (const id of m.ids) { const i = screens.get(id), live = i.win.size && i.dim ? [...i.win] : [all.get(id).root]; for (const r of live) for (const n of list(r, n => shape(n) && n.cornerRadius && n.h >= 24 && n.h <= 56 && texts(n).length && texts(n).length < 3 && n.w < 420)) { let up = n, hit = i.box.has(n); while (up && !hit) { hit = i.go.has(up); up = up.up; } if (!hit && !list(n, k => i.go.has(k) || i.field.has(k)).length) idle.add(label(n).replace(/ [\d–]+$/, "")); } }
  say(`눌러도 갈 곳이 없는 것 (${m.name})`, idle);
}
say("빠진 것", lost); say("확인할 것", warn);
