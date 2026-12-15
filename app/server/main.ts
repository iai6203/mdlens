// 표준 출력은 Neovim과 주고받는 통로다. 로그는 반드시 console.error로 남긴다.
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
    // 빌드하면 웹 앱(dist/web)은 이 파일(dist/server.js) 옆에 있다.
    staticDir: values["static-dir"] ?? fileURLToPath(new URL("web", import.meta.url)),
    port: values.port === undefined ? undefined : Number(values.port),
  });
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
