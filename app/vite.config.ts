import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// 목차는 행 높이를 상수로 두고 마우스를 올린 항목의 스크롤 위치를 계산한다. app.css의 행 높이와 같아야 한다.
const CONTENTS_ROW_HEIGHT = 22;

function contentsRowHeight(): Plugin {
  const original = "const ROW_HEIGHT = 16;";
  return {
    name: "mdlens-contents-row-height",
    enforce: "pre",
    transform(code, id) {
      if (!id.endsWith("/MarkdownContentsRail.tsx")) return;
      if (!code.includes(original)) this.error(`"${original}" not found in ${id}`);
      return { code: code.replace(original, `const ROW_HEIGHT = ${CONTENTS_ROW_HEIGHT};`), map: null };
    },
  };
}

export default defineConfig({
  root: "web",
  plugins: [contentsRowHeight(), react()],
  build: { outDir: "../dist/web", emptyOutDir: true, chunkSizeWarningLimit: Infinity },
});
