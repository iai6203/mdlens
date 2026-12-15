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

/** 빌드된 웹 앱 폴더(root, 절대 경로) 안의 파일만 응답한다. */
export async function serveStatic(root: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const path = decode(req.url!.split("?", 1)[0]);
  if (path === undefined) return fail(res, 400);

  const file = resolve(root, `.${path === "/" ? "/index.html" : path}`);
  if (!file.startsWith(root + sep)) return fail(res, 404);
  return sendFile(req, res, file);
}

/** 문서에 들어 있는 로컬 이미지를 응답한다: /api/image?path=<경로>&base=<문서 폴더> */
export async function serveLocalImage(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // DNS rebinding으로 다른 사이트가 이 서버와 같은 출처인 척하는 것을 막는다.
  if (req.headers.host !== `127.0.0.1:${req.socket.localPort}`) return fail(res, 403);

  const query = new URLSearchParams(req.url!.slice(req.url!.indexOf("?")));
  const path = query.get("path") ?? "";
  const base = query.get("base") ?? "/";
  // 마크다운에는 "그림%201.png"처럼 인코딩해 적기도 한다. 이름에 %가 그대로 든 파일은 원래 경로로 찾는다.
  const asWritten = resolve(base, path);
  const exists = await stat(asWritten).then(() => true, () => false);
  const file = exists ? asWritten : resolve(base, decode(path) ?? path);
  if (!(extname(file).toLowerCase() in IMAGE_TYPES)) return fail(res, 404);
  return sendFile(req, res, file, {
    // SVG를 탭에서 직접 열어도 그 안의 스크립트가 이 서버의 권한으로 실행되지 않게 한다.
    "Content-Security-Policy": "sandbox",
    // 다른 사이트가 <img>로 로컬 이미지의 존재와 크기를 알아내지 못하게 한다.
    "Cross-Origin-Resource-Policy": "same-origin",
  });
}
