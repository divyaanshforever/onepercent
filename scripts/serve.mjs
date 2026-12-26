import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname } from "node:path";
const root = resolve("out");
const mime = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
  ".json": "application/json",
};
createServer(async (req, res) => {
  if (!/^localhost:3000$/.test(req.headers.host || "")) {
    res.writeHead(403);
    return res.end();
  }
  const path = new URL(req.url, "http://localhost:3000").pathname;
  if (path === "/api/ai") {
    res.writeHead(503, { "content-type": "application/json" });
    return res.end(
      JSON.stringify({
        error: "AI needs a deployed Worker. You can still log manually.",
      }),
    );
  }
  const file = resolve(root, "." + (path === "/" ? "/index.html" : path));
  if (file.startsWith(root + "/") && mime[extname(file)]) {
    try {
      const b = await readFile(file);
      res.writeHead(200, {
        "content-type": mime[extname(file)],
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "x-frame-options": "DENY",
      });
      return res.end(b);
    } catch {}
  }
  res.writeHead(404);
  res.end();
}).listen(3000, "localhost", () =>
  console.log("Connected build at http://localhost:3000"),
);
