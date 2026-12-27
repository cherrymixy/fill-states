# fill-states

> A Claude Code skill for designers. Give it a Figma link and it finds the states you forgot: empty, loading, error, no results, confirm dialogs.
> It draws them by cloning your own screens, so colors, type and spacing stay yours. Your originals are never edited.
> When the screens look right, it turns them into a clickable web prototype driven by the real buttons in your design.

**Figma 화면에서 빠진 상태를 찾아 같은 무드로 그리고, 실제 버튼을 눌러보는 프로토타입까지 만드는 Claude Code 스킬입니다.**

![원래 있던 화면 하나에서 빈 화면, 로딩, 오류, 검색 결과 없음을 만든 모습](docs/images/before-after.png)

- 원본 화면은 고치지 않습니다. 복제한 화면만 바꿉니다.
- 원본에 있는 색과 글자 스타일만 씁니다.
- 고르기 전에는 Figma에 아무것도 그리지 않습니다. 만들 상태를 처음부터 적었을 때만 바로 그립니다.

## 토큰 비교

목록 화면 하나에 빈 화면, 로딩, 오류를 그린 결과입니다.

| 방식 | 합계 토큰 | 걸린 시간 | 비용 |
| --- | --- | --- | --- |
| 도구 없이 그냥 부탁 (3번의 중간값) | 1,181,166 | 126초 | $1.90 |
| balise-ui-states (1번) | 1,179,556 | 145초 | $1.98 |
| **fill-states** (3번의 중간값) | **436,262** | **106초** | **$1.18** |

도구 없이 할 때보다 합계 토큰이 63%, 비용이 38% 적었습니다. 출력 토큰은 오히려 19% 많았습니다. 화면 하나, 파일 하나에서 잰 숫자라 다른 파일에서는 다를 수 있습니다. 측정 조건과 원래 숫자는 [benchmark/results.md](benchmark/results.md)에 있습니다.

## 설치

필요한 것: [Claude Code](https://claude.com/claude-code), 연결된 Figma MCP, 그리고 프로토타입을 만들 때 쓰는 [Node.js](https://nodejs.org).

터미널에 아래를 붙여 넣습니다.

```bash
git clone https://github.com/cherrymixy/fill-states.git
mkdir -p ~/.claude/skills
cp -R fill-states/skills/fill-states ~/.claude/skills/
```

Claude Code를 새로 열고 `/fill-states`를 입력했을 때 사용 예가 한 줄 나오면 된 것입니다.

## 사용법

편집할 수 있는 Figma 파일이어야 합니다. 처음에는 복제본으로 해보세요.

**빠진 상태를 모두 찾기**

```
/fill-states [Figma 링크]
```

화면 하나의 링크면 그 화면과 딸린 화면을, 아니면 페이지 전체를 봅니다. 빠진 상태와 문구를 목록으로 보여주면, 뺄 번호나 고칠 문구를 말하고 "전부 만들어줘"라고 하면 됩니다.

**만들 상태를 이미 알 때** (토큰이 가장 적게 듭니다)

```
/fill-states [화면 링크] 빈 화면, 로딩, 오류
```

그다음은 말로 이어갑니다.

1. Figma의 노란 묶음에서 화면을 확인합니다. 직접 고치거나 말로 부탁합니다.
2. "괜찮아, 구현해줘"라고 하면 어떤 버튼이 어디로 가는지 표로 보여줍니다. 맞는지 확인해 주세요.
3. `prototype/` 폴더의 `index.html`을 열어 눌러봅니다. 평소에 만날 수 없는 오류는 화면 구석의 "오류 보기" 버튼으로 엽니다.

Figma를 고쳤으면 링크 뒤에 `--refresh`를 붙여 다시 읽게 합니다.

## 지원하는 것

| 요소 | 만드는 상태 |
| --- | --- |
| 목록 | 빈 화면, 로딩, 오류 |
| 입력 | 입력 오류, 저장 실패, 버리기 확인 |
| 검색과 필터 | 적용된 결과, 결과 없음 |
| 되돌리기 어려운 동작 | 되묻는 창, 실패 |
| 시간이 걸리는 동작 | 진행 중, 실패, 완료 |

## 아직 안 되는 것

- 웹 화면 파일 하나로만 시험했습니다. 다른 파일과 모바일 화면에서는 아직 확인하지 못했습니다.
- 보기 권한만 있는 파일은 그릴 수 없습니다. 내 드래프트로 복제해서 쓰세요.
- 파일에 본뜰 부품(되묻는 창, 오류 문구 등)이 없으면 그 상태는 그리지 않고 알려줍니다.
- 어두운 화면은 따로 부탁할 때만 만듭니다.
- 프로토타입은 개발 전 확인용입니다. 실제 데이터가 없고, 창 크기에 맞춰 바뀌는 화면이 아닙니다.
- 사진이 들어간 화면은 프로토타입에서 사진이 비어 보일 수 있습니다.

## 요소 추가하는 법

요소마다 필요한 상태와 문구는 [`skills/fill-states/parts/`](skills/fill-states/parts)에 쉬운 글로 적혀 있습니다. 코드를 몰라도 괜찮습니다. GitHub의 Issues에서 "새 요소 제안"을 골라 화면의 특징과 필요한 상태를 적어 주세요.

직접 고치려면 `parts/list.md`를 복사해 같은 순서로 채우고, `SKILL.md`의 요소 목록에 파일 이름을 더하면 됩니다.

## 라이선스

[MIT](LICENSE)

이미지 속 키핏(Keepit) 화면 디자인은 MIT에 포함되지 않습니다. 저작권은 cherrymixy에게 있으며, 허락 없이 가져다 쓸 수 없습니다. (`docs/images/`, `benchmark/`의 이미지)

The Keepit screen designs shown in the images are not covered by the MIT license. All rights reserved.
