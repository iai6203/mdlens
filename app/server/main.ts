// 표준 출력은 Neovim과의 통신 통로. 로그는 반드시 console.error로 기록
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { startRelay } from "./relay.ts";

const { values } = parseArgs({
  options: {
    "static-dir": { type: "string" },
    port: { type: "string" },
  },
});

try {
  await startRelay({
    input: process.stdin,
    output: process.stdout,
    // 빌드 후 웹 앱(dist/web)의 위치는 이 파일(dist/server.js) 옆
    staticDir: values["static-dir"] ?? fileURLToPath(new URL("web", import.meta.url)),
    port: values.port === undefined ? undefined : Number(values.port),
  });
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
