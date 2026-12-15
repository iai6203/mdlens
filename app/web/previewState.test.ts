import { describe, expect, it } from "vitest";
import { initialState, reducePreview } from "./previewState.ts";

describe("미리보기 상태(reducePreview)", () => {
  it("내용 메시지(content)를 받으면 본문(text)을 바꾸고 커서 줄(line)은 유지한다", () => {
    const state = { ...initialState, text: "이전", line: 3 };

    const next = reducePreview(state, { type: "content", text: "최신" });

    expect(next).toMatchObject({ text: "최신", line: 3 });
  });

  it("커서 메시지(cursor)를 받으면 커서 줄(line)만 바꾼다", () => {
    const state = { ...initialState, text: "본문", line: 3 };

    const next = reducePreview(state, { type: "cursor", line: 8 });

    expect(next).toMatchObject({ text: "본문", line: 8 });
  });

  it("연결이 끊기면(closed) 마지막 본문(text)을 남긴 채 종료(ended)로 표시한다", () => {
    const state = { ...initialState, text: "본문", line: 3 };

    const next = reducePreview(state, { type: "closed" });

    expect(next).toEqual({ text: "본문", line: 3, ended: true });
  });
});
