import { describe, expect, it } from "vitest";
import { findPageWidth } from "./pageWidth.ts";

describe("본문 폭 찾기(findPageWidth)", () => {
  it.each([
    ["compact", 832],
    ["medium", 1040],
    ["wide", null],
  ])("%s의 최대 폭(maxWidth)은 %s이다", (id, maxWidth) => {
    expect(findPageWidth(id).maxWidth).toBe(maxWidth);
  });

  it.each([
    ["주소에 값이 없으면", null],
    ["모르는 이름이면", "huge"],
  ])("%s compact를 쓴다", (_, id) => {
    expect(findPageWidth(id).id).toBe("compact");
  });
});
