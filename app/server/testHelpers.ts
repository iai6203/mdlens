// 테스트 전용 도구. 시나리오의 핵심 조건과 기대값은 여기에 두지 않고 각 테스트 본문에 둔다.
import { request } from "node:http";
import type { Readable, Writable } from "node:stream";
import { WebSocket } from "ws";

/** 도착 순서대로 하나씩 꺼내는 대기열. 아직 없으면 도착할 때까지 기다린다. */
export class Inbox {
  readonly all: unknown[] = [];
  #read = 0;
  #waiting: Array<() => void> = [];

  push(message: unknown): void {
    this.all.push(message);
    this.#waiting.shift()?.();
  }

  async next(): Promise<unknown> {
    const index = this.#read++;
    while (this.all.length <= index) {
      await new Promise<void>((resolve) => this.#waiting.push(resolve));
    }
    return this.all[index];
  }
}

/** 서버가 출력에 쓰는 JSON 줄을 모은다. */
export function readJsonLines(stream: Readable): Inbox {
  const inbox = new Inbox();
  let pending = "";
  stream.setEncoding("utf8");
  stream.on("data", (chunk: string) => {
    const lines = (pending + chunk).split("\n");
    pending = lines.pop()!;
    for (const line of lines) inbox.push(JSON.parse(line));
  });
  return inbox;
}

export function sendLine(input: Writable, message: unknown): void {
  input.write(`${JSON.stringify(message)}\n`);
}

export interface Browser {
  inbox: Inbox;
  socket: WebSocket;
  /** 연결이 끊기면 WebSocket 종료 코드로 끝난다. */
  closeCode: Promise<number>;
}

/** 브라우저처럼 접속한다. 브라우저는 항상 Origin을 보내므로 기본값은 서버 자신의 주소다. */
export async function openBrowser(url: string, origin = new URL(url).origin): Promise<Browser> {
  const socket = new WebSocket(url.replace(/^http/, "ws"), { origin });
  const inbox = new Inbox();
  // 접속 직후 오는 메시지를 놓치지 않도록 open보다 먼저 듣는다.
  socket.on("message", (data) => inbox.push(JSON.parse(data.toString())));
  const closeCode = new Promise<number>((resolve) => socket.on("close", resolve));
  await new Promise<void>((resolve, reject) => {
    socket.once("open", resolve);
    socket.once("error", reject);
  });
  return { inbox, socket, closeCode };
}

/** WebSocket 접속을 시도하고 거절 응답의 HTTP 상태 코드를 돌려준다. 접속되면 "opened"다. */
export function attemptWebSocket(url: string, origin?: string): Promise<number | "opened"> {
  const socket = new WebSocket(url.replace(/^http/, "ws"), origin === undefined ? {} : { origin });
  return new Promise((resolve, reject) => {
    socket.once("open", () => {
      socket.terminate();
      resolve("opened");
    });
    socket.once("unexpected-response", (req, res) => {
      resolve(res.statusCode!);
      req.destroy();
    });
    socket.on("error", reject);
  });
}

/** fetch는 "../"를 보내기 전에 정리하므로, 경로를 손대지 않고 그대로 요청한다. */
export function rawGet(
  url: string,
  path: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; body: string }> {
  const { hostname, port } = new URL(url);
  return new Promise((resolve, reject) => {
    const req = request({ hostname, port, path, headers, agent: false }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => (body += chunk));
      res.on("end", () => resolve({ status: res.statusCode!, body }));
    });
    req.on("error", reject);
    req.end();
  });
}
