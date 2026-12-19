// 실제 Neovim과 실제 서버를 연결해, 브라우저가 받는 메시지로 플러그인의 동작을 확인한다.
import { cp, mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openBrowser, type Browser } from "../server/testHelpers.ts";
import { PREVIEW_ENDED } from "../shared/protocol.ts";
import { Nvim, repoRoot } from "./nvim.ts";

let dir: string;
let nvim: Nvim;

beforeEach(async () => {
  dir = await realpath(await mkdtemp(join(tmpdir(), "mdlens-nvim-")));
  await writeFile(join(dir, "a.md"), "# A\n\n첫 문단\n\n둘째 문단\n");
  await writeFile(join(dir, "b.md"), "# B\n");
  await writeFile(join(dir, "note.txt"), "메모\n");
});

afterEach(async () => {
  await nvim?.kill();
  await rm(dir, { recursive: true, force: true });
});

/** 다른 프로그램이 차지한 포트다. 돌려준 release를 부르면 비워진다. */
async function occupyPort() {
  const other = createServer().listen(0, "127.0.0.1");
  await new Promise((resolve) => other.once("listening", resolve));
  return {
    port: (other.address() as AddressInfo).port,
    release: () => new Promise((resolve) => other.close(resolve)),
  };
}

/** 조건에 맞는 메시지가 올 때까지 읽는다. 중간 갱신의 횟수는 계약이 아니므로 건너뛴다. */
async function receive(browser: Browser, expected: Record<string, unknown>) {
  for (;;) {
    const message = await browser.inbox.next();
    if (JSON.stringify(message) === JSON.stringify({ ...(message as object), ...expected })) return message;
  }
}

async function openPreview(): Promise<Browser> {
  await nvim.type(":MdlensOpen<CR>");
  return openBrowser(await nvim.openedUrl());
}

describe("미리보기 열기(:MdlensOpen)", () => {
  it("브라우저를 열고 현재 버퍼의 내용, 파일 이름(name), 문서 폴더, 커서 줄을 보낸다", async () => {
    nvim = await Nvim.start(dir, ["+3", "a.md"]);

    const browser = await openPreview();

    expect(await browser.inbox.next()).toEqual({ type: "content", text: "# A\n\n첫 문단\n\n둘째 문단", name: "a.md", dir });
    expect(await browser.inbox.next()).toEqual({ type: "cursor", line: 3 });
  });

  it("이미 열려 있으면 서버를 새로 띄우지 않고 같은 주소를 다시 연다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    await openPreview();

    await nvim.type(":MdlensOpen<CR>");

    expect(await nvim.openedUrl(2)).toBe(await nvim.openedUrl(1));
  });

  it("설정한(setup) 테마와 본문 폭(width)을 주소에 담는다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    await nvim.lua(`require("mdlens").setup({ theme = "dark", color_theme = "tokyo-night", width = "wide" })`);

    await nvim.type(":MdlensOpen<CR>");

    const { searchParams } = new URL(await nvim.openedUrl());
    expect(Object.fromEntries(searchParams)).toEqual({ theme: "dark", color_theme: "tokyo-night", width: "wide" });
  });

  it("설정한(setup) 글꼴(font)을 주소에 담는다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    await nvim.lua(`require("mdlens").setup({ font = '"M+1 Nerd Font", A&B' })`);

    await nvim.type(":MdlensOpen<CR>");

    const { searchParams } = new URL(await nvim.openedUrl());
    expect(searchParams.get("font")).toBe('"M+1 Nerd Font", A&B');
  });

  it("설정한(setup) 명령(browser)으로 브라우저를 연다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    await nvim.lua(`require("mdlens").setup({ browser = { "open", "-a", "Firefox" } })`);

    await nvim.type(":MdlensOpen<CR>");
    await nvim.openedUrl();

    expect(await nvim.lua("return _G.open_options[1]")).toEqual({ cmd: ["open", "-a", "Firefox"] });
  });

  it("마크다운이 아닌 버퍼에서는 열지 않고 알린다", async () => {
    nvim = await Nvim.start(dir, ["note.txt"]);

    await nvim.type(":MdlensOpen<CR>");

    expect(await nvim.notices()).toEqual([expect.stringContaining("markdown")]);
    expect(await nvim.lua("return #_G.opened")).toBe(0);
  });

  // nitpick의 메시지 버퍼처럼 저장할 파일 없이 탭에서 편집하는 마크다운이다.
  it("파일이 아닌 버퍼(nofile)라도 버퍼 목록에 있으면(buflisted) 브라우저를 열고 내용을 보낸다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    await nvim.type(":tabnew | setlocal buflisted buftype=nofile filetype=markdown<CR>");
    await nvim.type("i# 메시지<Esc>");

    const browser = await openPreview();

    // 버퍼에 파일 이름이 없으므로 문서 폴더(dir)는 Neovim의 작업 폴더다.
    expect(await browser.inbox.next()).toEqual({ type: "content", text: "# 메시지", dir });
  });

  it("서버를 시작하지 못하면 이유를 알리고, 다시 열 수 있는 상태로 돌아온다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    await nvim.lua(`require("mdlens").setup({ node = "no-such-node" })`);
    await nvim.type(":MdlensOpen<CR>");
    expect(await nvim.notices()).toEqual([expect.stringContaining("no-such-node")]);

    await nvim.lua(`require("mdlens").setup({})`);
    const browser = await openPreview();

    expect(await browser.inbox.next()).toMatchObject({ type: "content" });
  });

  it("서버가 이유를 알리지 못하고 끝나면 표준 오류(stderr)의 내용을 알린다", async () => {
    // Given: 너무 오래된 Node처럼 서버 코드를 읽지 못하고 표준 오류에만 이유를 남긴 채 끝나는 Node다.
    const node = join(dir, "node");
    await writeFile(node, `#!/bin/sh\necho "SyntaxError: Unexpected token" >&2\nexit 1\n`, { mode: 0o755 });
    nvim = await Nvim.start(dir, ["a.md"]);
    await nvim.lua(`require("mdlens").setup({ node = "${node}" })`);

    await nvim.type(":MdlensOpen<CR>");

    expect(await nvim.notices()).toEqual([expect.stringContaining("SyntaxError: Unexpected token")]);
  });

  it("설치할 때 빌드를 빠뜨렸으면 해야 할 명령을 알린다", async () => {
    // Given: 빌드 결과(app/dist) 없이 플러그인 소스만 받은 상태다.
    const unbuilt = join(dir, "unbuilt");
    await cp(join(repoRoot, "lua"), join(unbuilt, "lua"), { recursive: true });
    await cp(join(repoRoot, "plugin"), join(unbuilt, "plugin"), { recursive: true });
    nvim = await Nvim.start(dir, ["a.md"], unbuilt);

    await nvim.type(":MdlensOpen<CR>");

    expect(await nvim.notices()).toEqual([expect.stringContaining("npm run setup")]);
  });

  it("지정한 포트(port)가 이미 쓰이고 있으면 이유를 알린다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const { port, release } = await occupyPort();
    await nvim.lua(`require("mdlens").setup({ port = ${port} })`);

    await nvim.type(":MdlensOpen<CR>");

    const notices = await nvim.notices();
    await release();
    expect(notices).toEqual([expect.stringContaining("EADDRINUSE")]);
  });
});

describe("잘못된 설정(setup)", () => {
  const DEFAULTS = { theme: "system", color_theme: "plannotator", width: "compact" };

  it.each([
    { options: `{ width = "wyde" }`, notice: 'mdlens: width must be "compact", "medium" or "wide"' },
    { options: `{ theme = "drak" }`, notice: 'mdlens: theme must be "system", "light" or "dark"' },
    { options: `{ widht = "wide" }`, notice: 'mdlens: unknown option "widht"' },
    { options: `{ filetypes = "markdown" }`, notice: "mdlens: filetypes must be a list of strings" },
    { options: `{ browser = "open" }`, notice: "mdlens: browser must be a list of strings" },
    { options: `{ port = 99999 }`, notice: "mdlens: port must be an integer from 0 to 65535" },
    { options: `{ color_theme = true }`, notice: "mdlens: color_theme must be a string" },
    { options: `{ font = 12 }`, notice: "mdlens: font must be a string" },
    { options: `{ node = 22 }`, notice: "mdlens: node must be a string" },
  ])("잘못된 설정(options) $options 은 이유(notice)를 알리고 기본값(DEFAULTS)으로 연다", async ({ options, notice }) => {
    nvim = await Nvim.start(dir, ["a.md"]);

    await nvim.lua(`require("mdlens").setup(${options})`);
    await nvim.type(":MdlensOpen<CR>");

    const { searchParams } = new URL(await nvim.openedUrl());
    expect(Object.fromEntries(searchParams)).toEqual(DEFAULTS);
    expect(await nvim.lua("return _G.open_options[1].cmd == nil")).toBe(true); // 시스템 기본 브라우저로 연다.
    expect(await nvim.lua("return _G.notices")).toEqual([notice]);
  });

  it("한 항목(width)이 잘못되어도 올바른 항목(theme)은 그대로 쓴다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);

    await nvim.lua(`require("mdlens").setup({ width = "wyde", theme = "dark" })`);
    await nvim.type(":MdlensOpen<CR>");

    const { searchParams } = new URL(await nvim.openedUrl());
    expect(Object.fromEntries(searchParams)).toEqual({ ...DEFAULTS, theme: "dark" });
    expect(await nvim.lua("return _G.notices")).toEqual([expect.stringContaining("width")]);
  });

  // 색 테마(color_theme)의 목록은 Plannotator가 정하므로 이름이 맞는지는 확인하지 않는다.
  it("모든 항목이 올바르면 아무것도 알리지 않는다(notices)", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);

    await nvim.lua(`require("mdlens").setup({
      port = 8123,
      theme = "light",
      color_theme = "no-such-theme",
      font = "Menlo",
      width = "medium",
      browser = { "open", "-a", "Firefox" },
      node = "node",
      filetypes = { "markdown", "mdx" },
    })`);

    expect(await nvim.lua("return #_G.notices")).toBe(0);
  });
});

describe("편집 따라가기", () => {
  it("저장하지 않은 입력도 입력 중에 바로 보낸다", async () => {
    nvim = await Nvim.start(dir, ["b.md"]);
    const browser = await openPreview();

    await nvim.type("A!"); // 입력 모드를 벗어나지 않는다.

    await receive(browser, { type: "content", text: "# B!" });
  });

  it("커서를 움직이면 커서 줄을 보낸다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();
    await receive(browser, { type: "cursor", line: 1 });

    await nvim.type("4j");

    await receive(browser, { type: "cursor", line: 5 });
  });

  it("다른 마크다운 버퍼로 옮기면 그 버퍼의 내용을 보낸다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();

    await nvim.type(":edit b.md<CR>");

    await receive(browser, { type: "content", text: "# B" });
  });

  it("마크다운이 아닌 버퍼로 옮기면 보던 문서를 유지한다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();
    await receive(browser, { type: "cursor", line: 1 });

    // 메모를 거쳐 b.md로 간다. 메모의 내용이 새어 나갔다면 b.md보다 먼저 도착한다.
    await nvim.type(":edit note.txt<CR>");
    await new Promise((resolve) => setTimeout(resolve, 200)); // 묶어 보내는 간격보다 길게 머문다.
    await nvim.type(":edit b.md<CR>");

    expect(await browser.inbox.next()).toMatchObject({ type: "content", text: "# B" });
  });
});

describe("편집 따라가기 — 파일이 아닌 창과 이름 변경", () => {
  // LSP 설명 창은 filetype이 markdown인 임시 버퍼를 쓴다.
  it("마크다운으로 표시되는 임시 창에 들어가도 보던 문서를 유지한다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();
    await browser.inbox.next(); // 내용
    await browser.inbox.next(); // 커서

    await nvim.lua(`
      local buffer = vim.api.nvim_create_buf(false, true)
      vim.api.nvim_buf_set_lines(buffer, 0, -1, false, { "hover" })
      vim.bo[buffer].filetype = "markdown"
      vim.api.nvim_open_win(buffer, true, { relative = "editor", row = 1, col = 1, width = 20, height = 3 })
    `);
    await new Promise((resolve) => setTimeout(resolve, 200)); // 묶어 보내는 간격보다 길게 머문다.
    await nvim.type(":quit<CR>:edit b.md<CR>");

    expect(await browser.inbox.next()).toMatchObject({ type: "content", text: "# B" });
  });

  // 미리보기를 켜 둔 채 nitpick의 메시지 버퍼를 새 탭으로 연 상황이다.
  it("파일이 아닌 버퍼(nofile)라도 버퍼 목록에 있으면(buflisted) 옮겨 갔을 때 그 버퍼의 내용을 보낸다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();

    await nvim.type(":tabnew | setlocal buflisted buftype=nofile filetype=markdown<CR>");
    await nvim.type("i# 메시지<Esc>");

    await receive(browser, { type: "content", text: "# 메시지" });
  });

  it("같은 폴더에서 이름을 바꾸면(:file) 새 파일 이름(name)을 보낸다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();

    await nvim.type(":file c.md<CR>");

    await receive(browser, { type: "content", name: "c.md", dir });
  });

  it("다른 폴더의 이름으로 바꾸면(:file) 새 문서 폴더(dir)를 보낸다", async () => {
    await mkdir(join(dir, "sub"));
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();

    await nvim.type(":file sub/c.md<CR>");

    await receive(browser, { type: "content", dir: join(dir, "sub") });
  });
});

describe("편집 따라가기 — 다른 창에 있는 동안", () => {
  // 터미널 창에서 실행한 도구가 문서를 고치고, Neovim이 바뀐 파일을 다시 읽은(autoread) 상황이다.
  it("외부에서 바뀐 파일을 다시 읽으면(:checktime) 바뀐 내용(content)과 문서 폴더(dir)를 보낸다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();
    await receive(browser, { type: "cursor", line: 1 });
    await nvim.type(":set autoread | new<CR>");

    await writeFile(join(dir, "a.md"), "# 외부에서 바뀐 문서\n");
    await nvim.type(":checktime<CR>");

    await receive(browser, { type: "content", text: "# 외부에서 바뀐 문서", dir });
  });

  it("다시 읽은(:checktime) 뒤에 이어진 변경의 내용(content)도 보낸다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();
    await nvim.type(":set autoread | new<CR>");
    await writeFile(join(dir, "a.md"), "# 첫 번째 변경\n");
    await nvim.type(":checktime<CR>");
    await receive(browser, { type: "content", text: "# 첫 번째 변경" });

    await nvim.lua(`vim.api.nvim_buf_set_lines(vim.fn.bufnr("a.md"), 0, -1, false, { "# 두 번째 변경" })`);

    await receive(browser, { type: "content", text: "# 두 번째 변경" });
  });

  it("보던 문서(b.md)가 아닌 마크다운 버퍼(a.md)가 바뀌면 그 내용(content)을 보내지 않는다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();
    await nvim.type(":edit b.md<CR>");
    await receive(browser, { type: "content", text: "# B" });
    await receive(browser, { type: "cursor", line: 1 });
    await nvim.type(":new<CR>");

    // 앞서 본 a.md를 먼저 바꾼다. 그 내용이 새어 나갔다면 b.md의 변경보다 먼저 도착한다.
    await nvim.lua(`vim.api.nvim_buf_set_lines(vim.fn.bufnr("a.md"), 0, -1, false, { "# A 변경" })`);
    await new Promise((resolve) => setTimeout(resolve, 200)); // 묶어 보내는 간격보다 길게 머문다.
    await nvim.lua(`vim.api.nvim_buf_set_lines(vim.fn.bufnr("b.md"), 0, -1, false, { "# B 변경" })`);

    expect(await browser.inbox.next()).toMatchObject({ type: "content", text: "# B 변경" });
  });

  it("보던 문서의 버퍼를 지워도(:bwipeout) 오류 없이 다음 마크다운 버퍼를 따라간다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();
    await nvim.type(":new<CR>");

    await nvim.type(":bwipeout a.md<CR>");
    await new Promise((resolve) => setTimeout(resolve, 200)); // 묶어 보내는 간격보다 길게 머문다.
    await nvim.type(":edit b.md<CR>");

    await receive(browser, { type: "content", text: "# B" });
    expect(await nvim.lua("return vim.v.errmsg")).toBe("");
  });
});

describe("서버가 시작하거나 끝나는 도중의 조작", () => {
  it("시작하는 중에 닫으면 브라우저를 열지 않고 서버도 남기지 않는다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);

    await nvim.lua(`local mdlens = require("mdlens"); mdlens.open(); mdlens.close()`);

    await vi.waitFor(async () => expect(await nvim.serverPids()).toEqual([]), 3000);
    expect(await nvim.lua("return #_G.opened")).toBe(0);
  });

  it("시작하는 중에 다시 열면 서버가 준비되었을 때 브라우저를 한 번만 연다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);

    await nvim.lua(`local mdlens = require("mdlens"); mdlens.open(); mdlens.open()`);

    const browser = await openBrowser(await nvim.openedUrl());
    expect(await browser.inbox.next()).toMatchObject({ type: "content" });
    expect(await nvim.lua("return #_G.opened")).toBe(1);
  });

  it("포트(port)를 고정하고 시작하는 중에 닫았다 바로 다시 열어도 열린다", async () => {
    const { port, release } = await occupyPort();
    await release();
    nvim = await Nvim.start(dir, ["a.md"]);
    await nvim.lua(`require("mdlens").setup({ port = ${port} })`);

    await nvim.lua(`local mdlens = require("mdlens"); mdlens.open(); mdlens.close(); mdlens.open()`);

    const browser = await openBrowser(await nvim.openedUrl());
    expect(await browser.inbox.next()).toMatchObject({ type: "content" });
    expect(await nvim.lua("return _G.notices")).toEqual([]);
  });

  it("다시 열기를 기다리는 중에 닫으면 열지 않는다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);

    await nvim.lua(`
      local mdlens = require("mdlens")
      mdlens.open(); mdlens.close(); mdlens.toggle(); mdlens.toggle()
    `);

    await vi.waitFor(async () => expect(await nvim.serverPids()).toEqual([]), 3000);
    expect(await nvim.lua("return #_G.opened")).toBe(0);
  });

  it("서버가 강제로 종료되면 알리고, 다시 열 수 있다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    await openPreview();
    const [pid] = await nvim.serverPids();

    process.kill(pid, "SIGKILL");

    expect(await nvim.notices()).toEqual([expect.stringContaining("signal 9")]);
    await nvim.type(":MdlensOpen<CR>");
    const browser = await openBrowser(await nvim.openedUrl(2));
    expect(await browser.inbox.next()).toMatchObject({ type: "content" });
  });
});

describe("미리보기 닫기", () => {
  it(":MdlensClose는 미리보기를 끝낸다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();

    await nvim.type(":MdlensClose<CR>");

    expect(await browser.closeCode).toBe(PREVIEW_ENDED);
  });

  it(":MdlensToggle은 닫혀 있으면 열고, 열려 있으면 닫고, 다시 열 수 있다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);

    await nvim.type(":MdlensToggle<CR>");
    const first = await openBrowser(await nvim.openedUrl(1));
    await nvim.type(":MdlensToggle<CR>");
    expect(await first.closeCode).toBe(PREVIEW_ENDED);

    await nvim.type(":MdlensToggle<CR>");
    const second = await openBrowser(await nvim.openedUrl(2));
    expect(await second.inbox.next()).toMatchObject({ type: "content" });
  });

  // markdown-preview.nvim에서 흔한 문제인, 남은 서버 프로세스를 막는다.
  it("Neovim이 비정상 종료해도 서버가 함께 끝난다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    const browser = await openPreview();
    const url = await nvim.openedUrl();

    await nvim.kill();

    expect(await browser.closeCode).toBe(PREVIEW_ENDED);
    await vi.waitFor(() => expect(fetch(url)).rejects.toThrow());
  });
});

describe("상태 점검(:checkhealth mdlens)", () => {
  /** 점검 결과 화면의 글자를 돌려준다. */
  async function checkHealth(nvim: Nvim): Promise<string> {
    await nvim.type(":checkhealth mdlens<CR>");
    return vi.waitFor(async () => {
      const text = await nvim.lua<string>(`return table.concat(vim.api.nvim_buf_get_lines(0, 0, -1, false), "\\n")`);
      if (!/OK|ERROR/.test(text)) throw new Error("health report is not ready");
      return text;
    }, 4000);
  }

  it("제대로 설치됐으면 Node 버전과 빌드 상태를 문제없음으로 보여 준다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);

    const report = await checkHealth(nvim);

    expect(report).toContain(`Node.js ${process.version}`);
    expect(report).toContain("preview app is built");
    expect(report).not.toContain("ERROR");
  });

  it("Node를 찾을 수 없으면 오류로 보여 준다", async () => {
    nvim = await Nvim.start(dir, ["a.md"]);
    await nvim.lua(`require("mdlens").setup({ node = "no-such-node" })`);

    expect(await checkHealth(nvim)).toMatch(/ERROR.*no-such-node/);
  });

  /** 버전(version)만 출력하는 가짜 Node를 만들어 그 경로를 돌려준다. */
  async function createNode(version: string): Promise<string> {
    const node = join(dir, "node");
    await writeFile(node, `#!/bin/sh\necho ${version}\n`, { mode: 0o755 });
    return node;
  }

  it.each(["v20.19.0", "v22.11.0"])("Node 버전(version)이 22.12보다 낮은 %s 이면 오류로 보여 준다", async (version) => {
    const node = await createNode(version);
    nvim = await Nvim.start(dir, ["a.md"]);
    await nvim.lua(`require("mdlens").setup({ node = "${node}" })`);

    const report = await checkHealth(nvim);

    expect(report).toContain(`ERROR Node.js 22.12 or later is required (found ${version})`);
    expect(report).not.toContain(`OK Node.js`);
  });

  it("Node 버전(version)이 최소 버전인 v22.12.0이면 문제없음으로 보여 준다", async () => {
    const version = "v22.12.0";
    const node = await createNode(version);
    nvim = await Nvim.start(dir, ["a.md"]);
    await nvim.lua(`require("mdlens").setup({ node = "${node}" })`);

    const report = await checkHealth(nvim);

    expect(report).toContain(`OK Node.js ${version}`);
    expect(report).not.toContain("ERROR");
  });
});
