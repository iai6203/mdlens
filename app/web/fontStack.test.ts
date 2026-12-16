import { describe, expect, it } from "vitest";
import { fontStack } from "./fontStack.ts";

describe("글꼴 목록 만들기(fontStack)", () => {
  it("설정한 글꼴 뒤에 아이콘 글꼴과 기본 글꼴(generic)을 잇는다", () => {
    expect(fontStack("JetBrainsMono Nerd Font", "monospace")).toBe(
      'JetBrainsMono Nerd Font, "mdlens Icons", monospace',
    );
  });

  it.each([
    ["숫자로 시작하는 이름", "3270 Nerd Font", '"3270 Nerd Font"'],
    ["기호가 있는 이름", "M+1 Nerd Font", '"M+1 Nerd Font"'],
    ["이미 따옴표로 감싼 이름", '"M+1 Nerd Font"', '"M+1 Nerd Font"'],
    ["목록 중 일부만 따옴표가 필요한 경우", "Menlo, 3270 Nerd Font", 'Menlo, "3270 Nerd Font"'],
    ["CSS 키워드", "system-ui", "system-ui"],
    ["닫히지 않은 따옴표", '"JetBrains Mono', "JetBrains Mono"],
    ["끝에 남은 쉼표", "Menlo,", "Menlo"],
    ["끝에 남은 세미콜론", "Menlo;", '"Menlo;"'],
  ])("%s도 올바른 CSS 값으로 만든다: %s", (_, font, expected) => {
    expect(fontStack(font, "sans-serif")).toBe(`${expected}, "mdlens Icons", sans-serif`);
  });
});
