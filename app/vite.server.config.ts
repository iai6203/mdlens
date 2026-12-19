import { defineConfig } from "vite";

// 서버를 의존성까지 묶은 파일 하나(dist/server.js)로 빌드. 설치 후 node_modules 불필요
export default defineConfig({
  build: {
    ssr: "server/main.ts",
    outDir: "dist",
    emptyOutDir: false,
    target: "node20",
    rollupOptions: { output: { entryFileNames: "server.js" } },
  },
  ssr: { noExternal: true },
});
