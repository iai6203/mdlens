import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startRelay } from "./relay.ts";
import { attemptWebSocket, openBrowser, rawGet, readJsonLines, sendLine } from "./testHelpers.ts";

type Relay = Awaited<ReturnType<typeof startRelay>>;

let root: string;
let staticDir: string;
let relays: Relay[];

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "mdlens-"));
  staticDir = join(root, "web");
  relays = [];
  await mkdir(join(staticDir, "assets"), { recursive: true });
  await writeFile(join(staticDir, "index.html"), "<title>mdlens</title>");
  await writeFile(join(staticDir, "assets", "app.js"), "export {};");
  await writeFile(join(staticDir, "assets", "app.css"), "body {}");
});

afterEach(async () => {
  await Promise.all(relays.map((relay) => relay.close()));
  await rm(root, { recursive: true, force: true });
});

/** Neovim 역할의 입력(input)과 출력(output)을 붙여 서버를 띄운다. */
async function start(options: { port?: number } = {}) {
  const input = new PassThrough();
  const output = new PassThrough();
  const toNeovim = readJsonLines(output);
  const relay = await startRelay({ input, output, staticDir, ...options });
  relays.push(relay);
  return { input, output, toNeovim, relay, url: relay.url };
}

describe("서버 시작(startRelay)", () => {
  it("접속 주소(url)가 담긴 준비 메시지를 출력(output)에 쓴다", async () => {
    const { toNeovim, url } = await start();

    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
    expect(await toNeovim.next()).toEqual({ type: "ready", url });
  });

  it("포트(port)를 지정하지 않으면 빈 포트를 골라 여러 개를 함께 띄울 수 있다", async () => {
    const first = await start();
    const second = await start();

    expect(second.url).not.toBe(first.url);
    expect((await fetch(first.url)).status).toBe(200);
    expect((await fetch(second.url)).status).toBe(200);
  });

  it("포트(port)를 지정하면 그 포트로 연다", async () => {
    // Given: 방금 닫혀 비어 있는 것이 확실한 포트(port)다.
    const previous = await start();
    const port = Number(new URL(previous.url).port);
    await previous.relay.close();

    const { url } = await start({ port });

    expect(url).toBe(`http://127.0.0.1:${port}/`);
    expect((await fetch(url)).status).toBe(200);
  });

  it("외부에서 접근할 수 없도록 127.0.0.1에만 연다(address)", async () => {
    const { relay } = await start();

    expect(relay.address).toBe("127.0.0.1");
  });

  describe("지정한 포트(port)가 이미 쓰이고 있는 경우", () => {
    it("시작에 실패한다", async () => {
      const port = Number(new URL((await start()).url).port);

      await expect(start({ port })).rejects.toThrow(/EADDRINUSE/);
    });

    it("출력(output)에 준비 메시지 없이 오류 메시지만 쓴다", async () => {
      const port = Number(new URL((await start()).url).port);
      const output = new PassThrough();
      const toNeovim = readJsonLines(output);

      await startRelay({ input: new PassThrough(), output, staticDir, port }).catch(() => {});

      expect(await toNeovim.next()).toEqual({ type: "error", message: expect.stringContaining(String(port)) });
      expect(toNeovim.all).toHaveLength(1);
    });
  });

  it("웹 앱이 빌드되지 않아 정적 폴더(staticDir)에 index.html이 없으면 시작에 실패한다", async () => {
    await rm(join(staticDir, "index.html"));

    await expect(start()).rejects.toThrow(/index\.html/);
  });

  it("정적 폴더(staticDir)에 index.html이 없으면 출력(output)에 오류 메시지만 쓴다", async () => {
    await rm(join(staticDir, "index.html"));
    const output = new PassThrough();
    const toNeovim = readJsonLines(output);

    await startRelay({ input: new PassThrough(), output, staticDir }).catch(() => {});

    expect(await toNeovim.next()).toEqual({ type: "error", message: expect.stringContaining("index.html") });
    expect(toNeovim.all).toHaveLength(1);
  });
});

describe("메시지 중계 — 브라우저가 연결된 상태", () => {
  it("내용 메시지(content)를 브라우저에 전달한다", async () => {
    const { input, url } = await start();
    const browser = await openBrowser(url);

    sendLine(input, { type: "content", text: "# 제목\n\n본문" });

    expect(await browser.inbox.next()).toEqual({ type: "content", text: "# 제목\n\n본문" });
  });

  it("내용 메시지(content)에 문서 폴더(dir)가 있으면 함께 전달한다", async () => {
    const { input, url } = await start();
    const browser = await openBrowser(url);

    sendLine(input, { type: "content", text: "본문", dir: "/docs" });

    expect(await browser.inbox.next()).toEqual({ type: "content", text: "본문", dir: "/docs" });
  });

  it("내용 메시지(content)에 파일 이름(name)이 있으면 함께 전달한다", async () => {
    const { input, url } = await start();
    const browser = await openBrowser(url);

    sendLine(input, { type: "content", text: "본문", name: "a.md" });

    expect(await browser.inbox.next()).toEqual({ type: "content", text: "본문", name: "a.md" });
  });

  it("커서 메시지(cursor)를 브라우저에 전달한다", async () => {
    const { input, url } = await start();
    const browser = await openBrowser(url);

    sendLine(input, { type: "cursor", line: 12 });

    expect(await browser.inbox.next()).toEqual({ type: "cursor", line: 12 });
  });

  it("브라우저가 여러 개면 모두에게 전달한다", async () => {
    const { input, url } = await start();
    const first = await openBrowser(url);
    const second = await openBrowser(url);

    sendLine(input, { type: "cursor", line: 3 });

    expect(await first.inbox.next()).toEqual({ type: "cursor", line: 3 });
    expect(await second.inbox.next()).toEqual({ type: "cursor", line: 3 });
  });

  it("한 번에 여러 줄이 들어오면 메시지마다 순서대로 전달한다", async () => {
    const { input, url } = await start();
    const browser = await openBrowser(url);

    input.write('{"type":"cursor","line":1}\n{"type":"cursor","line":2}\n');

    expect(await browser.inbox.next()).toEqual({ type: "cursor", line: 1 });
    expect(await browser.inbox.next()).toEqual({ type: "cursor", line: 2 });
  });

  it("한 줄이 나뉘어 들어오면 줄이 끝났을 때 한 메시지로 전달한다", async () => {
    const { input, url } = await start();
    const browser = await openBrowser(url);

    input.write('{"type":"cur');
    input.write('sor","line":7}\n');

    expect(await browser.inbox.next()).toEqual({ type: "cursor", line: 7 });
  });

  it("한글 한 글자가 바이트 중간에서 나뉘어 들어와도 깨지지 않는다", async () => {
    const { input, url } = await start();
    const browser = await openBrowser(url);

    // Given: UTF-8로 3바이트인 "한"의 첫 바이트 뒤에서 자른다.
    const line = Buffer.from('{"type":"content","text":"한글"}\n');
    const middleOfCharacter = line.indexOf(Buffer.from("한")) + 1;
    input.write(line.subarray(0, middleOfCharacter));
    input.write(line.subarray(middleOfCharacter));

    expect(await browser.inbox.next()).toEqual({ type: "content", text: "한글" });
  });

  it("본문(text)에 유니코드 줄 구분자(U+2028)가 그대로 있어도 한 메시지로 전달한다", async () => {
    const { input, url } = await start();
    const browser = await openBrowser(url);

    // Given: JSON은 이 문자를 이스케이프하지 않아도 되므로 실제 문자가 그대로 들어온다.
    const lineSeparator = String.fromCharCode(0x2028);
    input.write(`{"type":"content","text":"앞${lineSeparator}뒤"}\n`);

    expect(await browser.inbox.next()).toEqual({ type: "content", text: `앞${lineSeparator}뒤` });
  });
});

describe("메시지 중계 — 브라우저가 나중에 연결된 경우", () => {
  // 먼저 연결한 브라우저(first)가 받은 것을 확인해, 서버가 메시지를 처리한 뒤에 접속했음을 보장한다.

  it("마지막 내용 메시지(content)만 바로 받는다", async () => {
    const { input, url } = await start();
    const first = await openBrowser(url);
    sendLine(input, { type: "content", text: "이전" });
    sendLine(input, { type: "content", text: "최신" });
    await first.inbox.next();
    await first.inbox.next();

    const late = await openBrowser(url);

    expect(await late.inbox.next()).toEqual({ type: "content", text: "최신" });
    // 바로 다음 메시지가 새 커서여야 이전 내용이나 중복이 섞이지 않은 것이다.
    sendLine(input, { type: "cursor", line: 1 });
    expect(await late.inbox.next()).toEqual({ type: "cursor", line: 1 });
  });

  it("커서 메시지(cursor)가 먼저 왔더라도 내용(content), 커서(cursor) 순서로 받는다", async () => {
    const { input, url } = await start();
    const first = await openBrowser(url);
    sendLine(input, { type: "cursor", line: 5 });
    sendLine(input, { type: "content", text: "본문" });
    await first.inbox.next();
    await first.inbox.next();

    const late = await openBrowser(url);

    expect(await late.inbox.next()).toEqual({ type: "content", text: "본문" });
    expect(await late.inbox.next()).toEqual({ type: "cursor", line: 5 });
  });

  it("커서 메시지(cursor)만 있었으면 마지막 커서 메시지를 바로 받는다", async () => {
    const { input, url } = await start();
    const first = await openBrowser(url);
    sendLine(input, { type: "cursor", line: 5 });
    sendLine(input, { type: "cursor", line: 6 });
    await first.inbox.next();
    await first.inbox.next();

    const late = await openBrowser(url);

    expect(await late.inbox.next()).toEqual({ type: "cursor", line: 6 });
  });

  it("아직 메시지가 없었으면 다음에 들어온 메시지를 처음으로 받는다", async () => {
    const { input, url } = await start();
    const browser = await openBrowser(url);

    sendLine(input, { type: "content", text: "첫 내용" });

    expect(await browser.inbox.next()).toEqual({ type: "content", text: "첫 내용" });
  });
});

describe("잘못된 입력", () => {
  const invalidLines = [
    ["JSON이 아닌 줄", "not json"],
    ["null", "null"],
    ["숫자", "42"],
    ["배열", "[]"],
    ["알 수 없는 종류(type)", '{"type":"unknown"}'],
    ["본문(text)이 없는 내용 메시지", '{"type":"content"}'],
    ["문서 폴더(dir)가 문자열이 아닌 내용 메시지", '{"type":"content","text":"","dir":1}'],
    ["파일 이름(name)이 문자열이 아닌 내용 메시지", '{"type":"content","text":"","name":1}'],
    ["줄 번호(line)가 문자열인 커서 메시지", '{"type":"cursor","line":"12"}'],
    ["줄 번호(line)가 0인 커서 메시지", '{"type":"cursor","line":0}'],
    ["줄 번호(line)가 소수인 커서 메시지", '{"type":"cursor","line":1.5}'],
  ];

  it.each(invalidLines)("%s: 전달하지 않고 다음 메시지부터 계속 중계한다", async (_name, invalidLine) => {
    const { input, url } = await start();
    const browser = await openBrowser(url);

    input.write(`${invalidLine}\n`);
    sendLine(input, { type: "cursor", line: 1 });

    expect(await browser.inbox.next()).toEqual({ type: "cursor", line: 1 });
  });

  it.each(invalidLines)("%s: 출력(output)에 오류 메시지를 한 번 쓴다", async (_name, invalidLine) => {
    const { input, toNeovim, url } = await start();
    const browser = await openBrowser(url);

    input.write(`${invalidLine}\n`);
    sendLine(input, { type: "cursor", line: 1 });
    await browser.inbox.next(); // 잘못된 줄까지 처리됐다.

    expect(toNeovim.all).toEqual([
      { type: "ready", url },
      { type: "error", message: expect.any(String) },
    ]);
  });

  it("잘못된 메시지는 나중에 연결한 브라우저에도 보내지 않는다", async () => {
    const { input, toNeovim, url } = await start();
    await toNeovim.next(); // 준비 메시지
    sendLine(input, { type: "cursor", line: 4 });
    sendLine(input, { type: "cursor", line: -1 });
    await toNeovim.next(); // 오류 메시지: 잘못된 줄까지 처리됐다.

    const late = await openBrowser(url);

    expect(await late.inbox.next()).toEqual({ type: "cursor", line: 4 });
  });

  it("빈 줄은 오류 없이 무시한다", async () => {
    const { input, toNeovim, url } = await start();
    const browser = await openBrowser(url);

    input.write("\n\n");
    sendLine(input, { type: "cursor", line: 1 });
    await browser.inbox.next();

    expect(toNeovim.all).toEqual([{ type: "ready", url }]);
  });

  it("출력(output)이 끊겨도 중계를 계속한다", async () => {
    const { input, output, url } = await start();
    const browser = await openBrowser(url);

    // Given: 쓸 때마다 오류가 나므로 오류는 한 번으로 끝나지 않는다.
    output.emit("error", new Error("EPIPE"));
    output.emit("error", new Error("EPIPE"));
    output.destroy();
    input.write("not json\n");
    sendLine(input, { type: "cursor", line: 1 });

    expect(await browser.inbox.next()).toEqual({ type: "cursor", line: 1 });
  });
});

describe("종료", () => {
  // 웹 앱은 이 코드를 받으면 탭을 닫는다. 1001은 브라우저가 페이지를 떠날 때도 쓰므로 앱 전용 범위(4000~4999)의 코드를 쓴다.
  it("입력(input)이 닫히면 브라우저 연결을 미리보기 종료 코드(PREVIEW_ENDED) 4000으로 끊는다", async () => {
    const { input, url } = await start();
    const browser = await openBrowser(url);

    input.end();

    expect(await browser.closeCode).toBe(4000);
  });

  it("입력(input)이 닫히면 서버를 닫아(closed) 더 이상 접속을 받지 않는다", async () => {
    const { input, relay, url } = await start();

    input.end();
    await relay.closed;

    await expect(fetch(url)).rejects.toThrow();
  });

  it("브라우저가 HTTP 연결을 유지하고 있어도 닫기(close)가 끝난다", async () => {
    const { relay, url } = await start();
    await (await fetch(url)).text(); // fetch는 keep-alive 연결을 남긴다.
    await openBrowser(url);

    await relay.close();

    await expect(fetch(url)).rejects.toThrow();
  });

  it("요청을 보내지 않은 TCP 연결이 있어도 닫기(close)가 끝난다", async () => {
    const { relay, url } = await start();
    // Given: 브라우저가 미리 열어 두는 예비 연결처럼, 연결만 하고 아무것도 보내지 않는다.
    const idle = connect(Number(new URL(url).port), "127.0.0.1");
    idle.on("error", () => {});
    await once(idle, "connect");
    await fetch(url); // 서버가 앞선 연결까지 받아들였음을 보장한다.

    await relay.close();

    await expect(fetch(url)).rejects.toThrow();
  });

  it("거절당한 연결이 상대 쪽에서 닫히지 않고 남아 있어도 닫기(close)가 끝난다", async () => {
    const { relay, url } = await start();
    // Given: 403을 받고도 자기 쪽 연결을 닫지 않는 상대다(allowHalfOpen).
    const rejected = connect({ port: Number(new URL(url).port), host: "127.0.0.1", allowHalfOpen: true });
    rejected.on("error", () => {});
    rejected.write(
      "GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nOrigin: https://example.com\r\n\r\n",
    );
    const [response] = await once(rejected, "data");
    expect(String(response)).toContain("403");

    await relay.close();

    rejected.destroy();
    await expect(fetch(url)).rejects.toThrow();
  });

  it("종료 인사에 응답하지 않는 브라우저가 있어도 제한 시간 안에 닫기(close)가 끝난다", async () => {
    const { relay, url } = await start();
    const browser = await openBrowser(url);
    browser.socket.pause(); // 멈춘 탭: 서버가 보낸 종료 프레임을 읽지 않는다.

    // Then: ws의 기본 대기 시간은 30초라서, 강제로 끊지 않으면 테스트 제한 시간(5초)을 넘긴다.
    await relay.close();

    browser.socket.terminate();
    await expect(fetch(url)).rejects.toThrow();
  });

  it("입력(input)이 정상적으로 끝나지 않고 끊겨도 서버를 닫는다(closed)", async () => {
    const { input, relay, url } = await start();

    input.destroy();
    await relay.closed;

    await expect(fetch(url)).rejects.toThrow();
  });

  it("닫기(close)를 두 번 호출해도 오류가 나지 않는다", async () => {
    const { relay } = await start();

    await relay.close();

    await expect(relay.close()).resolves.toBeUndefined();
  });
});

describe("정적 파일", () => {
  it.each(["", "?x=1"])("루트 경로(/%s)를 요청하면 index.html을 응답한다", async (query) => {
    const { url } = await start();

    const response = await fetch(url + query);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(await response.text()).toBe("<title>mdlens</title>");
  });

  it.each([
    ["assets/app.js", /^text\/javascript/, "export {};"],
    ["assets/app.css", /^text\/css/, "body {}"],
  ])("자원(%s)을 알맞은 Content-Type으로 응답한다", async (path, contentType, body) => {
    const { url } = await start();

    const response = await fetch(url + path);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(contentType);
    expect(await response.text()).toBe(body);
  });

  it.each(["missing.js", "assets"])("파일이 아닌 경로(/%s)를 요청하면 404를 응답한다", async (path) => {
    const { url } = await start();

    expect((await fetch(url + path)).status).toBe(404);
  });

  it.each(["/../secret.txt", "/%2e%2e%2fsecret.txt", "/../web-private/secret.txt"])(
    "정적 폴더(staticDir) 밖을 가리키는 경로(%s)를 요청하면 404를 응답한다",
    async (path) => {
      // Given: 정적 폴더 밖에 실제로 파일이 있다. web-private은 이름이 staticDir(web)로 시작하는 이웃 폴더다.
      await writeFile(join(root, "secret.txt"), "secret");
      await mkdir(join(root, "web-private"));
      await writeFile(join(root, "web-private", "secret.txt"), "secret");
      const { url } = await start();

      const response = await rawGet(url, path);

      expect(response.status).toBe(404);
      expect(response.body).not.toContain("secret");
    },
  );

  it("퍼센트 인코딩이 잘못된 경로를 요청하면 400을 응답하고 계속 동작한다", async () => {
    const { url } = await start();

    expect((await rawGet(url, "/%zz")).status).toBe(400);
    expect((await fetch(url)).status).toBe(200);
  });

  it("HEAD 요청에는 본문 없이 200을 응답한다", async () => {
    const { url } = await start();

    const response = await fetch(url, { method: "HEAD" });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-length")).toBe(String("<title>mdlens</title>".length));
    expect(await response.text()).toBe("");
  });

  it("읽기가 아닌 요청(POST)에는 405를 응답한다", async () => {
    const { url } = await start();

    expect((await fetch(url, { method: "POST" })).status).toBe(405);
  });
});

// Plannotator의 Viewer는 로컬 이미지를 /api/image?path=<경로>&base=<문서 폴더>로 요청한다.
describe("문서의 로컬 이미지(/api/image)", () => {
  const imageUrl = (url: string, path: string, base?: string) =>
    `${url}api/image?${new URLSearchParams(base === undefined ? { path } : { path, base })}`;

  it("문서 폴더(base)를 기준으로 상대 경로(path)의 이미지를 응답한다", async () => {
    await mkdir(join(root, "docs"));
    await writeFile(join(root, "그림 1.png"), "png-bytes");
    const { url } = await start();

    const response = await fetch(imageUrl(url, "../그림 1.png", join(root, "docs")));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(await response.text()).toBe("png-bytes");
  });

  it("마크다운에서 퍼센트 인코딩된 경로(path)의 이미지도 찾는다", async () => {
    await writeFile(join(root, "그림 1.png"), "png-bytes");
    const { url } = await start();

    expect((await fetch(imageUrl(url, "그림%201.png", root))).status).toBe(200);
  });

  it("절대 경로(path)의 이미지를 응답한다", async () => {
    await writeFile(join(root, "a.svg"), "<svg/>");
    const { url } = await start();

    const response = await fetch(imageUrl(url, join(root, "a.svg")));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/svg+xml");
  });

  it("없는 이미지를 요청하면 404를 응답한다", async () => {
    const { url } = await start();

    expect((await fetch(imageUrl(url, "missing.png", root))).status).toBe(404);
  });

  it("이미지가 아닌 파일은 있어도 404를 응답한다", async () => {
    await writeFile(join(root, "secret.txt"), "secret");
    const { url } = await start();

    expect((await fetch(imageUrl(url, "secret.txt", root))).status).toBe(404);
  });

  // 이 헤더가 없으면 다른 사이트가 <img>로 로컬 이미지가 있는지와 그 크기를 알아낼 수 있다.
  it("다른 사이트의 페이지에는 이미지를 넣지 못하게 한다(Cross-Origin-Resource-Policy)", async () => {
    await writeFile(join(root, "a.png"), "png-bytes");
    const { url } = await start();

    const response = await fetch(imageUrl(url, "a.png", root));

    expect(response.headers.get("cross-origin-resource-policy")).toBe("same-origin");
  });

  // SVG에는 스크립트가 들어갈 수 있어, 이미지 주소를 탭에서 직접 열면 이 서버의 출처로 실행될 수 있다.
  it("이미지를 탭에서 직접 열어도 스크립트가 실행되지 않도록 샌드박스로 응답한다(Content-Security-Policy)", async () => {
    await writeFile(join(root, "a.svg"), "<svg/>");
    const { url } = await start();

    const response = await fetch(imageUrl(url, "a.svg", root));

    expect(response.headers.get("content-security-policy")).toBe("sandbox");
  });

  // 공격자가 자기 도메인을 127.0.0.1로 돌려놓아도(DNS rebinding) 로컬 파일을 읽지 못하게 한다.
  it("요청한 호스트(Host)가 이 서버의 주소가 아니면 403을 응답한다", async () => {
    await writeFile(join(root, "a.png"), "png-bytes");
    const { url } = await start();
    const { pathname, search } = new URL(imageUrl(url, "a.png", root));

    expect((await rawGet(url, pathname + search, { host: "example.com" })).status).toBe(403);
  });
});

// 로컬 서버는 브라우저에 열린 어느 사이트에서나 접속을 시도할 수 있다.
// 편집 중인 문서가 새어 나가지 않도록 이 서버가 띄운 페이지만 허용한다.
describe("WebSocket 접근 제한(Origin)", () => {
  it("이 서버의 주소에서 온 연결은 허용한다", async () => {
    const { url } = await start();

    expect(await attemptWebSocket(url, new URL(url).origin)).toBe("opened");
  });

  it("다른 사이트에서 온 연결은 403으로 거절한다", async () => {
    const { url } = await start();

    expect(await attemptWebSocket(url, "https://example.com")).toBe(403);
  });

  it("포트가 같아도 호스트가 localhost면 403으로 거절한다", async () => {
    const { url } = await start();

    expect(await attemptWebSocket(url, `http://localhost:${new URL(url).port}`)).toBe(403);
  });

  it("Origin이 없는 연결은 403으로 거절한다", async () => {
    const { url } = await start();

    expect(await attemptWebSocket(url)).toBe(403);
  });
});
