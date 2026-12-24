// Real key presses and mouse movement, sent to the test's own KWin over its fake-input
// protocol. (Playwright's go straight to the page, so they can't reach other windows.)
import { connect } from "node:net";

const CODES = { ctrl: 29, s: 31, o: 24, w: 17, esc: 1, down: 108, enter: 28 };
const LEFT_BUTTON = 0x110;
const IFACE = "org_kde_kwin_fake_input";

const u32 = (...n) => Buffer.from(new Uint32Array(n).buffer);
const fixed = (n) => u32(Math.round(n * 256));
const str = (s) => {
  const b = Buffer.alloc(Math.ceil((s.length + 1) / 4) * 4);
  b.write(s);
  return Buffer.concat([u32(s.length + 1), b]);
};
const msg = (id, op, ...body) => {
  const b = Buffer.concat(body);
  return Buffer.concat([u32(id, ((8 + b.length) << 16) | op), b]);
};

export async function connectInput(socketPath) {
  const sock = connect(socketPath);
  let buf = Buffer.alloc(0);
  await new Promise((resolve, reject) => {
    sock.on("error", reject);
    sock.on("data", (data) => {
      buf = Buffer.concat([buf, data]);
      while (buf.length >= 8) {
        const [id, word] = [buf.readUInt32LE(0), buf.readUInt32LE(4)];
        const [size, op] = [word >>> 16, word & 0xffff];
        if (buf.length < size) break;
        const body = buf.subarray(8, size);
        buf = buf.subarray(size);
        if (id === 1 && op === 0) reject(new Error(`Wayland error: ${body.toString("latin1")}`));
        if (id === 3 && op === 0) reject(new Error("KWin does not offer fake input")); // The list of globals has ended
        if (id !== 2 || op !== 0) continue;
        const length = body.readUInt32LE(4);
        if (body.toString("latin1", 8, 7 + length) !== IFACE) continue;
        const version = Math.min(4, body.readUInt32LE(8 + Math.ceil(length / 4) * 4));
        sock.write(msg(2, 0, u32(body.readUInt32LE(0)), str(IFACE), u32(version, 4))); // bind
        sock.write(msg(4, 0, str("ssce2-test"), str("test"))); // authenticate
        resolve();
      }
    });
    sock.write(msg(1, 1, u32(2))); // get_registry
    sock.write(msg(1, 0, u32(3))); // sync
  });

  const send = async (...message) => {
    sock.write(msg(4, ...message));
    await Bun.sleep(30);
  };
  return {
    async press(...combo) {
      for (const k of combo) await send(10, u32(CODES[k], 1));
      for (const k of combo.reverse()) await send(10, u32(CODES[k], 0));
    },
    async drag([x1, y1], [x2, y2]) {
      await send(9, fixed(x1), fixed(y1));
      await send(2, u32(LEFT_BUTTON, 1));
      for (let i = 1; i <= 10; i++) await send(9, fixed(x1 + ((x2 - x1) * i) / 10), fixed(y1 + ((y2 - y1) * i) / 10));
      await send(2, u32(LEFT_BUTTON, 0));
    },
  };
}
