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
const CLOSE_HANDSHAKE_TIMEOUT_MS = 1000;

export interface RelayOptions {
  input: Readable;
  output: Writable;
  staticDir: string;
  port?: number;
}

export interface Relay {
  url: string;
  address: string;
  close(): Promise<void>;
  closed: Promise<void>;
}

export async function startRelay({ input, output, staticDir, port = 0 }: RelayOptions): Promise<Relay> {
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
      }, CLOSE_HANDSHAKE_TIMEOUT_MS);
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
