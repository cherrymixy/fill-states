---
name: fill-states
description: 메인 화면 하나에서 빠진 상태 화면을 찾아 같은 무드로 Figma에 그리고, 확인이 끝나면 HTML/CSS 클릭 프로토타입으로 만든다.
argument-hint: "[메인 화면 Figma 링크]"
disable-model-invocation: true
---

입력: $ARGUMENTS

## 입력 확인

- 입력이 없거나 `figma.com/design/` 링크가 아니면 아래 한 줄만 답하고 끝낸다.
  `사용 예: /fill-states https://www.figma.com/design/파일키/이름?node-id=1-23`
- 맞으면 `받은 링크: [입력한 링크]`라고만 답하고 끝낸다. 아직 만드는 중이라 도구를 쓰지 않고 Figma도 호출하지 않는다.

## 진행 순서

1. 읽기
2. 무드 저장
3. 제안
4. 선택
5. 그리기
6. 확인
7. 구현
