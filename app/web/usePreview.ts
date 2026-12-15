import { useEffect, useReducer } from "react";
import type { PreviewMessage } from "../shared/protocol.ts";
import { initialState, reducePreview, type PreviewState } from "./previewState.ts";

/** 이 페이지를 띄운 서버에 연결해 Neovim이 보내는 내용과 커서를 따라간다. */
export function usePreview(): PreviewState {
  const [state, dispatch] = useReducer(reducePreview, initialState);

  useEffect(() => {
    const socket = new WebSocket(location.origin.replace(/^http/, "ws"));
    socket.onmessage = (event) => dispatch(JSON.parse(event.data) as PreviewMessage);
    socket.onclose = () => dispatch({ type: "closed" });
    return () => {
      socket.onclose = null;
      socket.close();
    };
  }, []);

  return state;
}
