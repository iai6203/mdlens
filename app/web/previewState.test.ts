import { describe, expect, it } from "vitest";
import { PREVIEW_ENDED } from "../shared/protocol.ts";
import { initialState, reducePreview, shouldCloseTab } from "./previewState.ts";

describe("미리보기 상태(reducePreview)", () => {
  it("내용 메시지(content)를 받으면 본문(text)을 바꾸고 커서 줄(cursorLine)은 유지한다", () => {
    const state = { ...initialState, text: "이전", cursorLine: 3 };

    const next = reducePreview(state, { type: "content", text: "최신" });

    expect(next).toMatchObject({ text: "최신", cursorLine: 3 });
  });

  it("내용 메시지(content)를 받으면 파일 이름(name)을 바꾼다", () => {
    const state = { ...initialState, name: "a.md" };

    const next = reducePreview(state, { type: "content", text: "본문", name: "b.md" });

    expect(next).toMatchObject({ name: "b.md" });
  });

  it("이름 없는 버퍼의 내용 메시지(content)를 받으면 이전 파일 이름(name)을 지운다", () => {
    const state = { ...initialState, name: "a.md" };

    const next = reducePreview(state, { type: "content", text: "본문" });

    expect(next.name).toBeUndefined();
  });

  it("커서 메시지(cursor)를 받으면 커서 줄(cursorLine)만 바꾼다", () => {
    const state = { ...initialState, text: "본문", cursorLine: 3 };

    const next = reducePreview(state, { type: "cursor", line: 8 });

    expect(next).toMatchObject({ text: "본문", cursorLine: 8 });
  });

  it("연결이 끊기면(closed) 마지막 본문(text)을 남긴 채 종료(ended)로 표시한다", () => {
    const state = { ...initialState, text: "본문", cursorLine: 3 };

    const next = reducePreview(state, { type: "closed" });

    expect(next).toEqual({ text: "본문", cursorLine: 3, ended: true });
  });
});

describe("탭 닫기 판단(shouldCloseTab)", () => {
  it("Neovim이 미리보기를 끝내 미리보기 종료 코드(PREVIEW_ENDED)로 끊기면 탭을 닫는다", () => {
    expect(shouldCloseTab(PREVIEW_ENDED)).toBe(true);
  });

  // 서버가 종료를 알리지 못하고 사라진 상황이다. 탭을 남겨 사용자가 무슨 일이 있었는지 알 수 있게 한다.
  it("종료 프레임(close frame) 없이 끊겨 비정상 종료 코드(1006)를 받으면 탭을 닫지 않는다", () => {
    expect(shouldCloseTab(1006)).toBe(false);
  });

  // 탭을 닫는 신호는 미리보기 종료 코드(PREVIEW_ENDED) 하나뿐이다.
  // 특히 1001은 브라우저가 새로고침이나 이동으로 페이지를 떠날 때도 쓰는 코드라서, 이때 탭이 닫히면 안 된다.
  it.each([
    { code: 1000, meaning: "일반 종료" },
    { code: 1001, meaning: "페이지 이탈" },
  ])("$meaning 코드($code)를 받으면 탭을 닫지 않는다", ({ code }) => {
    expect(shouldCloseTab(code)).toBe(false);
  });
});
