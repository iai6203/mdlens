import { useEffect, useReducer } from "react";
import type { PreviewMessage } from "../shared/protocol.ts";
import { initialState, reducePreview, shouldCloseTab, type PreviewState } from "./previewState.ts";

/** 이 페이지를 띄운 서버에 연결해 Neovim이 보내는 내용과 커서를 따라간다. */
export function usePreview(): PreviewState {
  const [state, dispatch] = useReducer(reducePreview, initialState);

  useEffect(() => {
    const socket = new WebSocket(location.origin.replace(/^http/, "ws"));
    socket.onmessage = (event) => dispatch(JSON.parse(event.data) as PreviewMessage);
    socket.onclose = (event) => {
      dispatch({ type: "closed" });
      // 브라우저가 스크립트로 탭을 닫지 못하게 막으면 탭이 남고, 종료 배지가 대신 보인다.
      if (shouldCloseTab(event.code)) window.close();
    };
    return () => {
      socket.onclose = null;
      socket.close();
    };
  }, []);

  return state;
}
