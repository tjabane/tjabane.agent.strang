import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const publicDir = join(__dirname, "public");
const port = Number(process.env.PORT || 3000);

let currentScene = {
  instruction: "",
  objects: []
};

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function json(res, status, payload) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

async function parseBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
    if (Buffer.concat(chunks).length > 64_000) {
      throw new Error("Request body is too large.");
    }
  }

  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};

  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("Body must be valid JSON.");
  }
}

function parseInstructionText(text) {
  const words = text.toLowerCase().split(/\s+/);
  const type = ["cube", "sphere", "cylinder", "cone", "torus", "plane"].find((shape) =>
    words.includes(shape)
  );
  const colorMatch = text.match(/#[0-9a-f]{6}\b/i);
  const atMatch = text.match(/\bat\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/i);
  const scaleMatch = text.match(/\bscale\s+(-?\d+(?:\.\d+)?)/i);

  const scale = scaleMatch ? Number(scaleMatch[1]) : 1;

  return {
    type: type || "cube",
    color: colorMatch?.[0] || "#4f8cff",
    position: atMatch ? [Number(atMatch[1]), Number(atMatch[2]), Number(atMatch[3])] : [0, 0, 0],
    rotation: [0.2, 0.35, 0],
    scale: [scale, scale, scale]
  };
}

function normalizeScene(body) {
  if (typeof body.instruction !== "string" || !body.instruction.trim()) {
    throw new Error("Expected an instruction string.");
  }

  return {
    instruction: body.instruction.trim(),
    objects: [parseInstructionText(body.instruction)]
  };
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const requestedPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const normalized = normalize(requestedPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(publicDir, normalized);

  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const file = await readFile(filePath);
    res.writeHead(200, {
      "content-type": mimeTypes[extname(filePath)] || "application/octet-stream"
    });
    res.end(file);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/api/scene") {
      json(res, 200, currentScene);
      return;
    }

    if (req.method === "POST" && req.url === "/api/plot") {
      const body = await parseBody(req);
      currentScene = normalizeScene(body);
      json(res, 200, currentScene);
      return;
    }

    if (req.method === "GET") {
      await serveStatic(req, res);
      return;
    }

    json(res, 405, { error: "Method not allowed." });
  } catch (error) {
    json(res, 400, { error: error.message });
  }
});

server.listen(port, () => {
  console.log(`3D plotter running at http://localhost:${port}`);
});
