// 테스트 전용 도구: 실제 Neovim을 화면 없이 띄우고 사용자처럼 조작한다.
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { vi } from "vitest";

const run = promisify(execFile);
export const repoRoot = join(import.meta.dirname, "../..");

export class Nvim {
  #process: ChildProcess;
  #socket: string;

  private constructor(process: ChildProcess, socket: string) {
    this.#process = process;
    this.#socket = socket;
  }

  static async start(dir: string, args: string[] = [], pluginRoot = repoRoot): Promise<Nvim> {
    const socket = join(dir, "nvim.sock");
    const process = spawn(
      "nvim",
      ["--headless", "--clean", "--listen", socket, "--cmd", `set rtp^=${pluginRoot} noswapfile`, ...args],
      { cwd: dir, stdio: "ignore" },
    );
    const nvim = new Nvim(process, socket);
    await vi.waitFor(() => {
      if (!existsSync(socket)) throw new Error("nvim is not ready");
    }, 3000);
    // 열린 주소와 알림을 나중에 확인할 수 있도록 기록한다.
    await nvim.lua(`
      _G.opened, _G.open_options, _G.notices = {}, {}, {}
      vim.ui.open = function(url, options)
        table.insert(_G.opened, url)
        table.insert(_G.open_options, options or {})
      end
      vim.notify = function(message) table.insert(_G.notices, message) end
    `);
    return nvim;
  }

  /** Lua 코드를 실행하고 return한 값을 돌려준다. */
  async lua<T = unknown>(code: string): Promise<T> {
    const expression = `json_encode(luaeval('assert(loadstring(_A))()', '${code.replaceAll("'", "''")}'))`;
    const { stdout } = await run("nvim", ["--server", this.#socket, "--remote-expr", expression]);
    return JSON.parse(stdout) as T;
  }

  /** 사용자가 키보드로 입력하는 것과 같다. */
  async type(keys: string): Promise<void> {
    await run("nvim", ["--server", this.#socket, "--remote-send", keys]);
  }

  /** Neovim이 띄운 서버 프로세스의 pid 목록이다. */
  serverPids(): Promise<number[]> {
    return this.lua<number[]>("return vim.api.nvim_get_proc_children(vim.fn.getpid())");
  }

  /** 브라우저로 count번째 주소가 열릴 때까지 기다려 돌려준다. */
  openedUrl(count = 1): Promise<string> {
    return vi.waitFor(async () => {
      const opened = await this.lua<string[]>("return _G.opened");
      if (opened.length < count) throw new Error(`opened ${opened.length} of ${count}`);
      return opened[count - 1];
    }, 4000);
  }

  /** 알림이 하나라도 뜰 때까지 기다려 모두 돌려준다. */
  notices(): Promise<string[]> {
    return vi.waitFor(async () => {
      const notices = await this.lua<string[]>("return _G.notices");
      if (notices.length === 0) throw new Error("no notices yet");
      return notices;
    }, 4000);
  }

  /** 비정상 종료를 포함해 Neovim을 끝낸다. */
  async kill(): Promise<void> {
    if (this.#process.exitCode !== null || this.#process.signalCode !== null) return;
    const exited = once(this.#process, "exit");
    this.#process.kill("SIGKILL");
    await exited;
  }
}
