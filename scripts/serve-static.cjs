// Tiny static file server for local testing (used by the Playwright end-to-end tests).
// Usage: node scripts/serve-static.cjs [port] [host]
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const port = Number(process.argv[2]) || 8090;
const host = process.argv[3] || "127.0.0.1";
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".cjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".csv": "text/csv; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml",
  ".png": "image/png", ".mp3": "audio/mpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8"
};

http.createServer((req, res) => {
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.join(root, rel);
  if (!file.startsWith(root + path.sep) || /[\\/](\.git|node_modules|\.superpowers)([\\/]|$)/.test(file)) { res.writeHead(404); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end("not found"); }
    const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
    const clip = file.endsWith(".mp3");   // like a real host: clips are cacheable and answer byte-range requests (Safari plays audio only that way)
    const head = { "Content-Type": type, "Cache-Control": clip ? "public, max-age=3600" : "no-store", ...(clip ? { "Accept-Ranges": "bytes" } : {}) };
    const m = clip && /^bytes=([0-9]*)-([0-9]*)$/.exec(req.headers.range || "");
    if (m && (m[1] || m[2])) {
      const start = m[1] ? Number(m[1]) : Math.max(0, buf.length - Number(m[2])), end = m[1] && m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1;
      if (start > end || start >= buf.length) { res.writeHead(416, { "Content-Range": "bytes */" + buf.length }); return res.end(); }
      res.writeHead(206, { ...head, "Content-Range": `bytes ${start}-${end}/${buf.length}`, "Content-Length": end - start + 1 });
      return res.end(buf.subarray(start, end + 1));
    }
    res.writeHead(200, { ...head, "Content-Length": buf.length });
    res.end(buf);
  });
}).listen(port, host, () => console.log(`serving ${root} on http://${host}:${port}`));
