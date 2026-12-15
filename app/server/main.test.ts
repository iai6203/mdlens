import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openBrowser, readJsonLines } from "./testHelpers.ts";

let staticDir: string;
let child: ChildProcess | undefined;

beforeEach(async () => {
  staticDir = await mkdtemp(join(tmpdir(), "mdlens-main-"));
  await writeFile(join(staticDir, "index.html"), "<title>mdlens</title>");
});

afterEach(async () => {
  child?.kill("SIGKILL");
  await rm(staticDir, { recursive: true, force: true });
});

describe("서버 프로세스(main.ts)", () => {
  // Neovim이 비정상 종료해도 stdin은 닫힌다. 이때 서버 프로세스가 남지 않아야 한다.
  it("표준 입력(stdin)이 닫히면 브라우저가 연결되어 있어도 정상 종료한다", async () => {
    const main = join(import.meta.dirname, "main.ts");
    const server = spawn(process.execPath, [main, "--static-dir", staticDir], {
      stdio: ["pipe", "pipe", "inherit"],
    });
    child = server;
    const exited = once(server, "exit");
    const ready = (await readJsonLines(server.stdout).next()) as { type: string; url: string };
    expect(ready.type).toBe("ready");
    await openBrowser(ready.url);

    server.stdin.end();

    expect(await exited).toEqual([0, null]);
  });

  // Neovim이 준비 메시지를 끝없이 기다리지 않도록, stdin이 열려 있어도 스스로 끝나야 한다.
  it("시작에 실패하면 표준 출력(stdout)에 오류 메시지를 쓰고 종료 코드 1로 끝난다", async () => {
    await rm(join(staticDir, "index.html"));
    const main = join(import.meta.dirname, "main.ts");
    const server = spawn(process.execPath, [main, "--static-dir", staticDir], {
      stdio: ["pipe", "pipe", "ignore"],
    });
    child = server;
    const exited = once(server, "exit");

    const message = await readJsonLines(server.stdout).next();

    expect(message).toEqual({ type: "error", message: expect.stringContaining("index.html") });
    expect(await exited).toEqual([1, null]);
  });
});
