import { describe, expect, it } from "vitest";
import { pageTitle } from "./pageTitle.ts";

describe("탭 제목(pageTitle)", () => {
  // 탭이 좁으면 뒤쪽이 잘리므로 파일 이름을 앞에 둔다.
  it("파일 이름(name)을 앞에 두고 mdlens를 뒤에 붙인다", () => {
    expect(pageTitle("README.md")).toBe("README.md - mdlens");
  });

  it("파일 이름(name)이 없으면 mdlens만 보여 준다", () => {
    expect(pageTitle(undefined)).toBe("mdlens");
  });
});
