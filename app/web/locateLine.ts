import type { Block } from "@plannotator/ui/types";
import { blockEndLine } from "@plannotator/ui/utils/parser";

export interface LineLocation {
  blockId: string;
  ratio: number;
}

export function locateLine(blocks: readonly Block[], line: number): LineLocation | null {
  const block = blocks.findLast((candidate) => candidate.startLine <= line);
  if (!block) return null;

  const lineCount = blockEndLine(block) - block.startLine + 1;
  return { blockId: block.id, ratio: Math.min((line - block.startLine) / lineCount, 1) };
}
