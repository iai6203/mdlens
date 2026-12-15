// 표준 출력은 Neovim과 주고받는 통로다. 로그는 반드시 console.error로 남긴다.
import { join } from "node:path";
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
    staticDir: values["static-dir"] ?? join(import.meta.dirname, "../dist/web"),
    port: values.port === undefined ? undefined : Number(values.port),
  });
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
