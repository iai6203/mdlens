import { parseMarkdownToBlocks } from "@plannotator/ui/utils/parser";
import { describe, expect, it } from "vitest";
import { locateLine } from "./locateLine.ts";

/** 찾은 블록의 내용과 블록 안에서의 위치(ratio)를 함께 돌려준다. */
function locate(lines: string[], line: number) {
  const blocks = parseMarkdownToBlocks(lines.join("\n"));
  const found = locateLine(blocks, line);
  return found && { content: blocks.find((block) => block.id === found.blockId)!.content, ratio: found.ratio };
}

describe("커서 줄의 블록 찾기(locateLine)", () => {
  it("커서 줄(line)에서 시작하는 블록을 찾는다", () => {
    expect(locate(["# 제목", "", "본문"], 3)).toEqual({ content: "본문", ratio: 0 });
  });

  it("커서가 블록 사이의 빈 줄에 있으면 바로 앞 블록의 끝(ratio 1)을 가리킨다", () => {
    expect(locate(["# 제목", "", "본문"], 2)).toEqual({ content: "제목", ratio: 1 });
  });

  it("여러 줄인 코드 블록에서는 블록 안에서의 위치(ratio)를 비율로 알려준다", () => {
    // Given: 1~5번 줄을 차지하는 코드 블록이고, 3번 줄은 다섯 줄 중 앞의 두 줄을 지난 위치다.
    const lines = ["```ts", "const a = 1;", "const b = 2;", "const c = 3;", "```"];

    expect(locate(lines, 3)).toEqual({ content: lines.slice(1, 4).join("\n"), ratio: 2 / 5 });
  });

  it("프론트매터가 있어도 원본 줄 번호(line)로 찾는다", () => {
    expect(locate(["---", "title: 문서", "---", "", "# 제목", "", "본문"], 7)).toEqual({ content: "본문", ratio: 0 });
  });

  it("커서가 첫 블록보다 앞에 있으면 아무것도 찾지 않는다(null)", () => {
    expect(locate(["", "", "본문"], 1)).toBeNull();
  });

  it("커서 줄(line)이 문서보다 뒤면 마지막 블록의 끝(ratio 1)을 가리킨다", () => {
    expect(locate(["# 제목", "", "본문"], 99)).toEqual({ content: "본문", ratio: 1 });
  });

  it("문서가 비어 있으면 아무것도 찾지 않는다(null)", () => {
    expect(locate([""], 1)).toBeNull();
  });
});
