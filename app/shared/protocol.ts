/** Neovim → 서버 → 브라우저 */
export type PreviewMessage =
  /** dir: 상대 경로 이미지의 기준이 되는 문서 폴더 */
  | { type: "content"; text: string; name?: string; dir?: string }
  | { type: "cursor"; line: number };

/** 서버 → Neovim */
export type ServerMessage =
  | { type: "ready"; url: string }
  | { type: "error"; message: string };

export const PREVIEW_ENDED = 4000;

export function parsePreviewMessage(line: string): PreviewMessage {
  const value: unknown = JSON.parse(line);
  if (typeof value !== "object" || value === null) throw new Error("message is not an object");

  const { type, text, name, dir, line: cursorLine } = value as Record<string, unknown>;
  if (type === "content") {
    if (typeof text !== "string") throw new Error("content.text is not a string");
    if (name !== undefined && typeof name !== "string") throw new Error("content.name is not a string");
    if (dir !== undefined && typeof dir !== "string") throw new Error("content.dir is not a string");
    return { type, text, name, dir };
  }
  if (type === "cursor") {
    if (!Number.isInteger(cursorLine) || (cursorLine as number) < 1) {
      throw new Error("cursor.line is not a positive integer");
    }
    return { type, line: cursorLine as number };
  }
  throw new Error(`unknown message type: ${String(type)}`);
}
