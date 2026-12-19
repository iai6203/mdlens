import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, resolve, sep } from "node:path";

const IMAGE_TYPES: Record<string, string> = {
  ".apng": "image/apng",
  ".avif": "image/avif",
  ".bmp": "image/bmp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

const CONTENT_TYPES: Record<string, string> = {
  ...IMAGE_TYPES,
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function fail(res: ServerResponse, status: number): void {
  res.writeHead(status).end();
}

async function sendFile(
  req: IncomingMessage,
  res: ServerResponse,
  file: string,
  headers: Record<string, string> = {},
): Promise<void> {
  if (req.method !== "GET" && req.method !== "HEAD") return fail(res, 405);
  const info = await stat(file).catch(() => undefined);
  if (!info?.isFile()) return fail(res, 404);

  res.writeHead(200, {
    "Content-Type": CONTENT_TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
    "Content-Length": info.size,
    ...headers,
  });
  if (req.method === "HEAD") return void res.end();
  createReadStream(file)
    .on("error", () => res.destroy())
    .pipe(res);
}

function decode(path: string): string | undefined {
  try {
    return decodeURIComponent(path);
  } catch {
    return undefined;
  }
}

export async function serveStatic(root: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const path = decode(req.url!.split("?", 1)[0]);
  if (path === undefined) return fail(res, 400);

  const file = resolve(root, `.${path === "/" ? "/index.html" : path}`);
  if (!file.startsWith(root + sep)) return fail(res, 404);
  return sendFile(req, res, file);
}

export async function serveLocalImage(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.headers.host !== `127.0.0.1:${req.socket.localPort}`) return fail(res, 403);

  const query = new URLSearchParams(req.url!.slice(req.url!.indexOf("?")));
  const path = query.get("path") ?? "";
  const base = query.get("base") ?? "/";
  const asWritten = resolve(base, path);
  const exists = await stat(asWritten).then(() => true, () => false);
  const file = exists ? asWritten : resolve(base, decode(path) ?? path);
  if (!(extname(file).toLowerCase() in IMAGE_TYPES)) return fail(res, 404);
  return sendFile(req, res, file, {
    "Content-Security-Policy": "sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
  });
}
