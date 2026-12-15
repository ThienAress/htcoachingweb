import { createServer } from "node:http";
import { readFile, realpath } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { dirname, extname, join, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: { port: { type: "string", default: "4179" }, lan: { type: "boolean" } },
});
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Cổng không hợp lệ.");

const root = await realpath(dirname(fileURLToPath(import.meta.url)));
const types = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".svg": "image/svg+xml", ".json": "application/json",
};

const server = createServer(async (request, response) => {
  const reject = () => response.writeHead(404).end();
  if (!["GET", "HEAD"].includes(request.method)) return reject();
  try {
    const path = decodeURIComponent(request.url.split("?")[0]);
    if (!path.startsWith("/") || /[\\:\0]/.test(path) || path.split("/").includes("..")) return reject();
    const file = await realpath(join(root, path === "/" ? "index.html" : path));
    const local = relative(root, file);
    const type = types[extname(file)];
    if (!type || local.startsWith("..") || isAbsolute(local)) return reject();
    const data = await readFile(file);
    response.writeHead(200, {
      "Content-Type": type + "; charset=utf-8", "Content-Length": data.length,
      "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    });
    response.end(request.method === "HEAD" ? undefined : data);
  } catch {
    reject();
  }
});

server.listen(port, values.lan ? "0.0.0.0" : "127.0.0.1", () => {
  const show = host => console.log(`http://${host}:${port}/`);
  show("127.0.0.1");
  if (values.lan) {
    for (const nic of Object.values(networkInterfaces()).flat()) {
      if (nic.family === "IPv4" && !nic.internal) show(nic.address);
    }
  }
});
