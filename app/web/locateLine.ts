import type { Block } from "@plannotator/ui/types";
import { blockEndLine } from "@plannotator/ui/utils/parser";

export interface LineLocation {
  blockId: string;
  /** 블록의 위(0)에서 아래(1)까지 중 커서가 있는 위치 */
  ratio: number;
}

/** 원본 줄 번호(line)가 그려진 블록과 그 안의 위치를 찾는다. */
export function locateLine(blocks: readonly Block[], line: number): LineLocation | null {
  const block = blocks.findLast((candidate) => candidate.startLine <= line);
  if (!block) return null;

  const lineCount = blockEndLine(block) - block.startLine + 1;
  return { blockId: block.id, ratio: Math.min((line - block.startLine) / lineCount, 1) };
}
