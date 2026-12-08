/**
 * `npm run page:mock`: the assistant page example against a real server.
 *
 * Serves examples/ (with this checkout's freshly built globals in place of
 * the committed copies) and answers the platform's public routes with
 * examples/page-mock.mjs, streaming the chat as the api does. Open
 * http://localhost:4319/page.html?server&lang=tr — not 4317 or 4318, which
 * other browser suites use.
 *
 * Nothing here is published: the package ships dist/ only.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { Readable } from "node:stream";
import { createPageMock } from "../examples/page-mock.mjs";

const root = new URL("..", import.meta.url).pathname;
const port = Number(process.argv[2] ?? process.env.PORT ?? 4319);
const bits = Number(process.env.PASS_BITS ?? 18);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".map": "application/json",
  ".woff2": "font/woff2",
};

const origin = `http://localhost:${port}`;
const mock = createPageMock({
  loadFixture: async (name) =>
    JSON.parse(await readFile(join(root, "examples/page-fixtures", name), "utf8")),
  assets: `${origin}/page-assets`,
  pageAddress: (lang) => `${origin}/page.html?server&lang=${lang}`,
  bits,
});

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", origin);
    const body =
      req.method === "POST"
        ? await new Promise((ok) => {
            const parts = [];
            req.on("data", (c) => parts.push(c));
            req.on("end", () => ok(Buffer.concat(parts)));
          })
        : undefined;
    const answer = await mock.handle(
      new Request(url, { method: req.method, headers: { "content-type": "application/json" }, body })
    );
    if (answer) {
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      if (answer.body) Readable.fromWeb(answer.body).pipe(res);
      else res.end();
      return;
    }
    const file = normalize(decodeURIComponent(url.pathname)).replace(/^\/+/, "") || "page.html";
    if (file.includes("..")) throw new Error("outside");
    const built = join(root, "dist", file);
    const path =
      file.endsWith(".global.js") && existsSync(built) ? built : join(root, "examples", file);
    const data = await readFile(path);
    res.writeHead(200, {
      "content-type": TYPES[extname(path)] ?? "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
  }
}).listen(port, () => {
  console.log(`assistant page example: ${origin}/page.html?server&lang=tr (visitor pass: ${bits} bits)`);
});
