import { PREVIEW_ENDED, type PreviewMessage } from "../shared/protocol.ts";

export interface PreviewState {
  text: string;
  /** 파일 이름. 이름 없는 버퍼에는 없다. */
  name?: string;
  /** 상대 경로 이미지의 기준이 되는 문서 폴더 */
  dir?: string;
  /** Neovim 커서가 있는 원본 줄 번호. 아직 모르면 null이다. */
  line: number | null;
  /** Neovim에서 미리보기를 닫아 더 이상 갱신되지 않는다. */
  ended: boolean;
}

export const initialState: PreviewState = { text: "", line: null, ended: false };

export function reducePreview(state: PreviewState, event: PreviewMessage | { type: "closed" }): PreviewState {
  switch (event.type) {
    case "content":
      return { ...state, text: event.text, name: event.name, dir: event.dir };
    case "cursor":
      return { ...state, line: event.line };
    case "closed":
      return { ...state, ended: true };
  }
}

export function shouldCloseTab(code: number): boolean {
  return code === PREVIEW_ENDED;
}
