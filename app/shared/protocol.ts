/** Neovim → 서버 → 브라우저 */
export type PreviewMessage =
  /** name은 파일 이름이며 이름 없는 버퍼에는 없다. dir은 상대 경로 이미지의 기준이 되는 문서 폴더다. */
  | { type: "content"; text: string; name?: string; dir?: string }
  /** line은 1부터 시작하는 원본 줄 번호다. */
  | { type: "cursor"; line: number };

/** 서버 → Neovim */
export type ServerMessage =
  | { type: "ready"; url: string }
  | { type: "error"; message: string };

/** 미리보기가 끝나서 서버가 연결을 끊을 때 쓰는 WebSocket 종료 코드. 웹 앱은 이 코드를 받으면 탭을 닫는다.
 * 1001은 브라우저가 새로고침이나 이동으로 페이지를 떠날 때도 쓰므로, 앱 전용 범위(4000~4999)의 코드를 쓴다. */
export const PREVIEW_ENDED = 4000;

/** JSON 한 줄을 메시지로 해석한다. 형식에 맞지 않으면 이유를 담아 예외를 던진다. */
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
