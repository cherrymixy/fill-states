// 읽기 전용. 같은 페이지에서 원본 이름으로 시작하는 프레임 이름만 돌려준다.
const root = await figma.getNodeByIdAsync("NODE_ID");
if (!root) return "오류: 노드 없음";
let page = root; while (page.type !== "PAGE") page = page.parent;
await figma.setCurrentPageAsync(page);
const tops = page.children.flatMap(n => n.type === "SECTION" ? [n, ...n.children] : [n]);
return tops.filter(n => n.id !== root.id && n.type === "FRAME" && n.name.startsWith(root.name)).map(n => n.id + " " + n.name).join("\n") || "없음";
