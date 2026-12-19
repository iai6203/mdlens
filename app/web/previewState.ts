import { PREVIEW_ENDED, type PreviewMessage } from "../shared/protocol.ts";

export interface PreviewState {
  text: string;
  name?: string;
  dir?: string;
  cursorLine: number | null;
  ended: boolean;
}

export const initialState: PreviewState = { text: "", cursorLine: null, ended: false };

export function reducePreview(state: PreviewState, event: PreviewMessage | { type: "closed" }): PreviewState {
  switch (event.type) {
    case "content":
      return { ...state, text: event.text, name: event.name, dir: event.dir };
    case "cursor":
      return { ...state, cursorLine: event.line };
    case "closed":
      return { ...state, ended: true };
  }
}

export function shouldCloseTab(code: number): boolean {
  return code === PREVIEW_ENDED;
}
