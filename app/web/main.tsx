import "@fontsource-variable/inter";
import "@fontsource-variable/geist-mono";
import "katex/dist/katex.min.css";
import "@plannotator/ui/styles.css";
import "@plannotator/ui/contents-rail.css";
import "./fonts.css";
import "./app.css";
import { configurePlannotatorUI } from "@plannotator/ui/configure";
import { createRoot } from "react-dom/client";
import { App } from "./App";

// 설정은 Neovim이 정한다. 기본 저장소(쿠키)는 같은 호스트의 Plannotator와 섞일 수 있어 메모리로 바꾼다.
const settings = new Map<string, string>();
configurePlannotatorUI({
  storageBackend: {
    getItem: (key) => settings.get(key) ?? null,
    setItem: (key, value) => void settings.set(key, value),
    removeItem: (key) => void settings.delete(key),
  },
});

createRoot(document.getElementById("root")!).render(<App />);
