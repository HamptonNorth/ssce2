import { afterAll, expect, test } from "bun:test";
import { statSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { createCommands } from "../../../server/commands.js";
import { startServer } from "../../../server/http.js";
import { announce, handOver, retire } from "../../../server/instance.js";
import { runtimeDir } from "../../../server/paths.js";
import { sandbox, WEB_DIR } from "./helpers.js";

sandbox();
const commands = { echo: (args) => args, fail: () => { throw new Error("Went wrong"); }, nothing: () => {} };
const opened = [];
const server = startServer({ port: 0, webDir: WEB_DIR, commands, onOpen: (path, add) => opened.push([path, add]) });
afterAll(() => server.stop());
const { origin } = server;
const launchUrl = server.newLaunchUrl();

const launch = await fetch(launchUrl, { redirect: "manual" });
const setCookie = launch.headers.get("set-cookie");
const cookie = setCookie.split(";")[0];
const get = (path, headers = {}) => fetch(origin + path, { headers: { cookie, ...headers } });
const run = (name, args = {}, headers = {}) =>
  fetch(`${origin}/command/${name}`, { method: "POST", body: JSON.stringify(args), headers: { cookie, origin, ...headers } });

test("the launch link signs in once", async () => {
  expect(launch.status).toBe(302);
  expect(setCookie).toContain("HttpOnly");
  expect(setCookie).toContain("SameSite=Strict");
  expect((await fetch(launchUrl, { redirect: "manual" })).status).toBe(403);
});

test("serves the frontend with the right types", async () => {
  const page = await get("/");
  expect(page.status).toBe(200);
  expect(page.headers.get("content-type")).toStartWith("text/html");
  expect((await get("/js/app.js")).headers.get("content-type")).toStartWith("text/javascript");
  expect((await get("/no-such")).status).toBe(404);
});

test("commands return values and errors", async () => {
  expect(await (await run("echo", { a: "é" })).json()).toEqual({ value: { a: "é" } });
  expect(await (await run("nothing")).json()).toEqual({ value: null });
  expect(await (await run("fail")).json()).toEqual({ error: "Went wrong" });
  for (const name of ["nope", "constructor", "__proto__"]) {
    expect((await (await run(name)).json()).error).toStartWith("Unknown command");
  }
});

test("refuses requests that are not from the app", async () => {
  expect((await fetch(origin)).status).toBe(403);
  expect((await fetch(`${origin}/command/echo`, { method: "POST", body: "{}", headers: { origin } })).status).toBe(403);
  expect((await run("echo", {}, { origin: "http://evil.example" })).status).toBe(403);
  expect((await get("/command/echo")).status).toBe(403);
  expect((await fetch(`${origin}/command/echo`, { method: "POST", body: "{}", headers: { cookie } })).status).toBe(403);
  expect((await get("/", { host: "evil.example" })).status).toBe(403);
});

test("never serves files outside the frontend folder", async () => {
  // node:http sends the path exactly as written; fetch would tidy it first
  const raw = (path) =>
    new Promise((resolve, reject) => {
      const { hostname, port } = new URL(origin);
      request({ hostname, port, path, headers: { cookie } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      }).on("error", reject).end();
    });
  for (const path of ["/../package.json", "/%2e%2e/package.json", "/..%2fpackage.json", "/js/../../package.json", "/..\\package.json"]) {
    expect(await raw(path)).not.toBe(200);
  }
});

test("a command-line file is handed out once", () => {
  const backend = createCommands(WEB_DIR, "/tmp/x.png");
  expect(backend.commands.get_cli_file_arg()).toBe("/tmp/x.png");
  expect(backend.commands.get_cli_file_arg()).toBeNull();
  backend.close();
});

test("events reach the open page, and only the app can listen", async () => {
  const url = `${origin.replace("http", "ws")}/events`;
  expect(server.hasPage()).toBe(false);

  const refused = new WebSocket(url, { headers: { origin } }); // No cookie
  expect(await new Promise((resolve) => ((refused.onopen = () => resolve("open")), (refused.onerror = () => resolve("refused"))))).toBe("refused");

  const page = new WebSocket(url, { headers: { origin, cookie } });
  await new Promise((resolve) => (page.onopen = resolve));
  const message = new Promise((resolve) => (page.onmessage = (e) => resolve(JSON.parse(e.data))));
  await Bun.sleep(20);
  expect(server.hasPage()).toBe(true);
  server.send("open-file", "/a é.png");
  expect(await message).toEqual({ event: "open-file", payload: "/a é.png" });
  page.close();
});

test("a second launch hands over its file, and needs the secret", async () => {
  const port = Number(new URL(origin).port);
  announce(port, "wrong");
  expect(await handOver(port, "/a é.png", false, 150)).toBe(false);
  announce(port, server.instanceSecret);
  expect(await handOver(port, "/a é.png")).toBe(true);
  expect(await handOver(port, "/b.png", true)).toBe(true);
  expect(await handOver(port, null)).toBe(true);
  expect(opened).toEqual([["/a é.png", false], ["/b.png", true], [null, false]]);
  if (process.platform !== "win32") expect(statSync(join(runtimeDir(), `ssce2-${port}.secret`)).mode & 0o777).toBe(0o600);

  // A web page has an origin, so it is refused even with the secret
  const headers = { origin, authorization: `Bearer ${server.instanceSecret}` };
  expect((await fetch(`${origin}/instance/open`, { method: "POST", body: "{}", headers })).status).toBe(403);
  retire(port);
});
