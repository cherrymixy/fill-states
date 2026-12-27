// 모든 프로토타입에서 같은 파일. 화면마다 다른 것은 HTML 안의 연결표(SCREENS)뿐이다.
const main = document.querySelector("main"), typed = {}; let now, timer, busy, shift = 0;
const $ = s => [...main.querySelectorAll(s)], shown = e => !e.closest("[hidden]"), wins = () => $("[data-win]").filter(shown), fields = () => $("[data-field]").filter(shown);
const go = to => { if (to) location.href = to; };
const toast = text => {
  const t = document.getElementById("toast"); if (!t || !text) return;
  main.querySelector("[role=status]")?.remove(); const e = t.content.firstElementChild.cloneNode(true); e.querySelector("span").textContent = text; main.append(e); setTimeout(() => e.remove(), 4000);
};
// 누른 버튼이 1초 동안 처리 중으로 바뀌었다가 넘어간다
const press = (a, to) => {
  const leave = () => { if (a.dataset.toast) sessionStorage.toast = a.dataset.toast; to === location.hash ? show() : go(to); };
  if (!a.dataset.busy) return leave();
  const t = [a, ...a.querySelectorAll("*")].find(n => !n.children.length && n.textContent.trim()), old = t.textContent;
  t.textContent = a.dataset.busy; busy = true; timer = setTimeout(() => { t.textContent = old; busy = false; leave(); }, 1000);
};

const show = () => {
  const id = decodeURIComponent(location.hash.slice(1)) || ENTER, i = Math.max(0, SCREENS.findIndex(s => s.id === id)), focus = document.activeElement?.dataset?.field;
  now = SCREENS[i]; clearTimeout(timer);
  for (const e of $("[data-s]")) e.toggleAttribute("hidden", !e.dataset.s.split(" ").includes(String(i))); // 그림(svg)에는 e.hidden이 듣지 않는다
  main.hidden = false;
  if (!i) for (const k in typed) delete typed[k];
  for (const f of fields()) { f.value = typed[f.dataset.field] ?? f.defaultValue; ink(f); if (f.dataset.field === focus) f.focus(); }
  place();
  if (now.after) timer = setTimeout(() => location.replace(now.after[1]), now.after[0]);
  toast(sessionStorage.toast); delete sessionStorage.toast;
  document.getElementById("errors")?.remove();
  if (now.errors) {
    const box = Object.assign(document.createElement("details"), { id: "errors" }), top = document.createElement("summary"), list = now.errors.map(([name, to]) => Object.assign(document.createElement("a"), { textContent: name, href: to }));
    top.textContent = document.documentElement.lang === "ko" ? "오류 보기" : "Show errors"; box.append(top, ...list); document.body.append(box);
    // 화면의 버튼을 가리면 왼쪽으로 옮긴다
    const q = box.getBoundingClientRect(); box.hidden = true;
    if ([q.left, q.right].some(x => document.elementFromPoint(x, q.top + q.height / 2)?.closest("main a, main [data-href]"))) box.style.cssText = "right:auto;left:16px";
    box.hidden = false;
  }
};
// 창은 보이는 곳 가운데에, 알림은 보이는 곳 아래에, 목록은 누른 줄 옆에 둔다
const place = () => {
  const H = main.offsetHeight, top = scrollY, view = innerHeight;
  for (const w of wins()) {
    Object.assign(w.style, { translate: "", height: "", overflow: "" }); const r = w.getBoundingClientRect(), y = r.top + top; let dy = 0;
    // 옆에서 열리는 긴 창은 보이는 높이에 맞춘다
    if (r.height > H * 0.8) { if (H > view) Object.assign(w.style, { translate: `0 ${top}px`, height: view + "px", overflow: "auto" }); continue; }
    if (w.dataset.win === "창") dy = Math.max(top + 16, Math.min(top + (view - r.height) / 2, H - r.height)) - y;
    else if (w.dataset.win === "알림") dy = Math.min(0, top + view - H);
    else dy = Math.max(top + 8 - y, Math.min(shift, top + view - 8 - r.height - y));
    if (dy) w.style.translate = `0 ${dy}px`;
  }
};
const ink = f => { if (f.dataset.ink) f.style.color = f.value ? f.dataset.ink : ""; };
const num = s => +String(s).replace(/[^\d]/g, "");
const wrong = f => (f.dataset.rule || "").split("|").some(r => {
  const v = f.value.trim(), other = m => fields().find(o => o.dataset.field === m)?.value.trim() ?? ""; let m;
  if (r === "필수") return !v || /^0+$/.test(v);
  if (r === "이메일") return !/^\S+@\S+\.\S+$/.test(v);
  if (m = r.match(/^(\d+)자 이상$/)) return v.length < m[1];
  if (m = r.match(/^(.+)[와과] 같음$/)) return v !== other(m[1]);
  if (m = r.match(/^(.+) 이상$/)) return num(v) < num(/^[\d,.]+$/.test(m[1]) ? m[1] : other(m[1]));
  if (m = r.match(/^(.+) 이하$/)) return num(v) > num(/^[\d,.]+$/.test(m[1]) ? m[1] : other(m[1]));
});

document.addEventListener("click", e => {
  if (busy) return e.preventDefault();
  const top = wins().at(-1), a = e.target.closest("main a, main [data-href]");
  if (a && !(now.close && top && top.dataset.win === "창" && !top.contains(a))) {
    e.preventDefault();
    for (const f of fields()) typed[f.dataset.field] = f.value;
    const first = a.dataset.row && $("[data-row='1']").filter(shown).find(k => k.getAttribute("href") === a.getAttribute("href") && k.dataset.href === a.dataset.href);
    shift = first ? a.getBoundingClientRect().top - first.getBoundingClientRect().top : 0;
    return a.dataset.bad && fields().some(wrong) ? go(a.dataset.bad) : press(a, a.getAttribute("href") || a.dataset.href);
  }
  e.target.closest("[data-box]")?.querySelector("[data-field]:not([hidden])")?.focus();
  if (now.close && top && main.contains(e.target) && !top.contains(e.target)) { e.preventDefault(); go(now.close); }
}, true);
document.addEventListener("keydown", e => {
  if (busy) return;
  if (e.key === "Escape") go(now.close);
  if (e.key === "Enter" && e.target.dataset?.field) (e.target.closest("[data-win]") || main).querySelectorAll("[data-bad]").forEach(b => shown(b) && b.click());
});
// 검색: 적은 말이 결과 화면에 있으면 결과로, 없으면 결과 없음으로 간다
let wait;
document.addEventListener("input", e => {
  const f = e.target; if (!f.dataset?.field) return;
  typed[f.dataset.field] = f.value; ink(f); clearTimeout(wait);
  if (f.dataset.typed) wait = setTimeout(() => {
    if (!f.value.trim()) return go(f.dataset.home);
    const i = SCREENS.findIndex(s => "#" + s.id === decodeURIComponent(f.dataset.typed)), has = $("*").some(n => !n.children.length && n.textContent.includes(f.value.trim()) && (p => !p || p.dataset.s.split(" ").includes(String(i)))(n.closest("[data-s]")));
    go(has || !f.dataset.none ? f.dataset.typed : f.dataset.none);
  }, 500);
});
addEventListener("hashchange", show);
addEventListener("load", place);
addEventListener("scroll", () => { if (wins().some(w => w.offsetHeight >= innerHeight)) place(); });
show();
