import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { extname } from "node:path";
import { pipeline } from "node:stream/promises";
import { env } from "./storage.mjs";
import { MAX_MULTIPART_BYTES } from "../lib/nomination";
import * as api from "../app/api/[...path]/route";
import * as auth from "../app/auth/[...path]/route";

const origin = new URL(process.env.PUBLIC_BASE_URL || "http://127.0.0.1:8788").origin;
const directory = new URL("./public/", import.meta.url);
const types = { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".html": "text/html; charset=utf-8" };
const files = new Map();
for (const file of readdirSync(directory, { recursive: true })) {
  const type = types[extname(file)];
  if (type) files.set("/" + file, { type, body: readFileSync(new URL(file, directory)) });
}

/** Serve the public bundle or dispatch to an existing server route.
 * @param input Incoming Node request behind the ingress.
 * @returns Web response for the caller.
 * @throws Error on database or request failures.
 */
async function dispatch(input) {
  const url = new URL(origin + input.url);
  if (url.origin !== origin) return new Response(null, { status: 400 });
  const path = url.pathname;
  if (path === "/api/health") {
    env.DB.prepare("SELECT 1 FROM migrations LIMIT 1").first();
    return Response.json({ status: "ok" });
  }
  const routes = path.startsWith("/api/") ? api : path.startsWith("/auth/") ? auth : null;
  if (!routes) {
    const file = files.get(path === "/" ? "/index.html" : path);
    if (!file) return new Response(null, { status: 404 });
    return new Response(file.body, { headers: { "Content-Type": file.type } });
  }
  if (!["GET", "POST"].includes(input.method)) return new Response(null, { status: 405 });
  const headers = new Headers(input.headers);
  const forwarded = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  headers.set("cf-connecting-ip", forwarded || input.socket.remoteAddress);
  const init = { method: input.method, headers };
  if (input.method === "POST") {
    const limit = path === "/api/upload" ? MAX_MULTIPART_BYTES : 32768;
    if (Number(headers.get("content-length")) > limit) return Response.json({ error: "Request too large" }, { status: 413 });
    let size = 0;
    const chunks = [];
    for await (const chunk of input) {
      size += chunk.length;
      if (size > limit) return Response.json({ error: "Request too large" }, { status: 413 });
      chunks.push(chunk);
    }
    init.body = Buffer.concat(chunks);
  }
  return routes[input.method](new Request(url, init));
}

/** Forward headers, cookies and streaming responses without exposing server failures.
 * @param input Incoming request.
 * @param output HTTP response writer.
 */
async function serve(input, output) {
  try {
    const response = await dispatch(input);
    output.statusCode = response.status;
    for (const [key, value] of response.headers) {
      if (key !== "set-cookie") output.setHeader(key, value);
    }
    output.setHeader("Set-Cookie", response.headers.getSetCookie());
    output.setHeader("X-Content-Type-Options", "nosniff");
    output.setHeader("Referrer-Policy", "same-origin");
    if (response.body) await pipeline(response.body, output);
    else output.end();
  } catch {
    if (!output.headersSent) output.writeHead(500);
    output.end();
  }
}

createServer(serve).listen(Number(process.env.PORT || 8788), process.env.BIND_ADDRESS || "127.0.0.1");
