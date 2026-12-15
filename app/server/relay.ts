import { once } from "node:events";
import { access } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import type { Readable, Writable } from "node:stream";
import { StringDecoder } from "node:string_decoder";
import { WebSocketServer, type WebSocket } from "ws";
import {
  parsePreviewMessage,
  PREVIEW_ENDED,
  type PreviewMessage,
  type ServerMessage,
} from "../shared/protocol.ts";
import { serveLocalImage, serveStatic } from "./files.ts";

const HOST = "127.0.0.1";
/** 종료 인사에 답하지 않는 브라우저를 기다려 주는 시간. */
const CLOSE_GRACE_MS = 1000;

export interface RelayOptions {
  /** Neovim이 보내는 줄 단위 JSON */
  input: Readable;
  /** Neovim에 알리는 줄 단위 JSON */
  output: Writable;
  /** 빌드된 웹 앱 폴더 */
  staticDir: string;
  /** 지정하지 않으면 빈 포트를 고른다. */
  port?: number;
}

export interface Relay {
  url: string;
  address: string;
  close(): Promise<void>;
  /** 서버가 완전히 닫히면 끝난다. */
  closed: Promise<void>;
}

export async function startRelay({ input, output, staticDir, port = 0 }: RelayOptions): Promise<Relay> {
  // Neovim이 먼저 사라지면 쓰기가 EPIPE로 실패한다. 정리는 input이 닫힐 때 한다.
  output.on("error", () => {});
  const notify = (message: ServerMessage) => output.write(`${JSON.stringify(message)}\n`);

  const root = resolve(staticDir);
  const server = createServer((req, res) =>
    req.url!.startsWith("/api/image?") ? serveLocalImage(req, res) : serveStatic(root, req, res),
  );
  try {
    await access(join(staticDir, "index.html")).catch(() => {
      throw new Error(`web app is not built: ${join(staticDir, "index.html")} is missing (run "npm run build" in app/)`);
    });
    server.listen(port, HOST);
    await once(server, "listening");
  } catch (error) {
    notify({ type: "error", message: (error as Error).message });
    throw error;
  }

  const { address, port: actualPort } = server.address() as AddressInfo;
  const origin = `http://${HOST}:${actualPort}`;

  const sockets = new WebSocketServer({ noServer: true });
  const latest: { content?: PreviewMessage; cursor?: PreviewMessage } = {};
  const send = (socket: WebSocket, message: PreviewMessage) => socket.send(JSON.stringify(message));

  server.on("upgrade", (req, socket, head) => {
    socket.on("error", () => {});
    if (req.headers.origin !== origin) {
      // 업그레이드 소켓은 closeAllConnections가 닫아 주지 않으므로, 상대가 닫지 않아도 여기서 끝낸다.
      socket.once("finish", () => socket.destroy());
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      return;
    }
    sockets.handleUpgrade(req, socket, head, (browser) => {
      browser.on("error", () => {});
      if (latest.content) send(browser, latest.content);
      if (latest.cursor) send(browser, latest.cursor);
    });
  });

  const receive = (line: string) => {
    if (line.trim() === "") return;
    let message: PreviewMessage;
    try {
      message = parsePreviewMessage(line);
    } catch (error) {
      notify({ type: "error", message: `invalid message: ${(error as Error).message}` });
      return;
    }
    latest[message.type] = message;
    for (const browser of sockets.clients) send(browser, message);
  };

  // readline은 본문에 그대로 들어올 수 있는 U+2028도 줄바꿈으로 보므로 직접 "\n"으로만 나눈다.
  const decoder = new StringDecoder("utf8");
  let pending = "";
  const onData = (chunk: Buffer) => {
    const lines = (pending + decoder.write(chunk)).split("\n");
    pending = lines.pop()!;
    lines.forEach(receive);
  };

  const closed = once(server, "close").then(() => {});
  let closing = false;
  const close = () => {
    if (!closing) {
      closing = true;
      input.off("data", onData);
      input.pause();
      server.close();
      server.closeAllConnections();
      for (const browser of sockets.clients) browser.close(PREVIEW_ENDED);
      const timer = setTimeout(() => {
        for (const browser of sockets.clients) browser.terminate();
      }, CLOSE_GRACE_MS);
      void closed.then(() => clearTimeout(timer));
    }
    return closed;
  };

  input.on("data", onData);
  input.on("end", close);
  input.on("close", close);
  input.on("error", close);

  const url = `${origin}/`;
  notify({ type: "ready", url });
  return { url, address, close, closed };
}
