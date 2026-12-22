// The local web server: serves the frontend and runs its commands.
//
// These commands can read and write the user's files, so other web pages and
// other users must not reach them. Every request needs the right Host, no
// foreign Origin, and the session cookie from a launch link that works once.
import { join } from "node:path";

const secret = () => crypto.randomUUID() + crypto.randomUUID();
const deny = (reason) => new Response(reason, { status: 403 });

/**
 * @param {Object} options
 * @param {number} options.port - 0 picks a free port
 * @param {string} options.webDir - Folder holding the frontend
 * @param {Object} options.commands - Functions by command name
 */
export function startServer({ port, webDir, commands }) {
  const session = secret();
  let launchToken = secret();
  const pages = new Set();

  async function runCommand(req, name) {
    // Bun closes idle requests after 10 seconds, but a file dialog can stay open for minutes
    server.timeout(req, 0);
    if (!Object.hasOwn(commands, name)) return Response.json({ error: `Unknown command: ${name}` });
    try {
      return Response.json({ value: (await commands[name](await req.json())) ?? null });
    } catch (err) {
      return Response.json({ error: err.message });
    }
  }

  async function serveFile(pathname) {
    // URL parsing has already resolved any ".."
    const file = Bun.file(join(webDir, pathname === "/" ? "index.html" : pathname));
    if (!(await file.exists())) return new Response("Not found", { status: 404 });
    return new Response(file, { headers: { "cache-control": "no-cache" } });
  }

  function handle(req) {
    const { pathname, searchParams } = new URL(req.url);
    if (req.headers.get("host") !== host) return deny("Wrong host"); // Stops DNS rebinding
    const from = req.headers.get("origin");
    if (from && from !== origin) return deny("Wrong origin");

    if (pathname === "/launch") {
      if (!launchToken || searchParams.get("token") !== launchToken) return deny("This launch link has expired");
      launchToken = null;
      return new Response(null, {
        status: 302,
        headers: { location: "/", "set-cookie": `ssce2=${session}; HttpOnly; SameSite=Strict; Path=/` },
      });
    }

    const cookies = (req.headers.get("cookie") || "").split(/;\s*/);
    if (!cookies.includes(`ssce2=${session}`)) return deny("Not signed in");

    if (pathname === "/events") {
      return from && server.upgrade(req) ? undefined : deny("Expected a WebSocket from the app");
    }
    if (pathname.startsWith("/command/")) {
      if (req.method !== "POST" || !from) return deny("Commands must be sent by the app");
      return runCommand(req, pathname.slice("/command/".length));
    }
    return serveFile(pathname);
  }

  const server = Bun.serve({
    hostname: "127.0.0.1",
    port,
    maxRequestBodySize: 1024 ** 3, // .ssce files hold base64 images and snapshots
    fetch: handle,
    websocket: {
      idleTimeout: 0, // Keep the connection however long the app is idle
      open: (page) => void pages.add(page),
      close: (page) => void pages.delete(page),
      message() {},
    },
  });
  const host = `127.0.0.1:${server.port}`;
  const origin = `http://${host}`;

  return {
    origin,
    launchUrl: `${origin}/launch?token=${launchToken}`,
    /** Send an event to the open page. Returns false if there is none. */
    send(event, payload) {
      for (const page of pages) page.send(JSON.stringify({ event, payload }));
      return pages.size > 0;
    },
    stop: () => server.stop(true),
  };
}
