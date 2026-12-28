import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { io } from "socket.io-client";

async function until(read, message, timeout = 4000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = read();
    if (result) return result;
    await delay(16);
  }
  throw new Error("Timed out waiting for " + message);
}

test(
  "served browser build and independent clients complete a multiplayer round",
  { timeout: 45000 },
  async (t) => {
    const server = spawn(process.execPath, ["server/index.js"], {
      env: { ...process.env, HOST: "127.0.0.1", PORT: "0" },
      stdio: ["ignore", "pipe", "inherit"],
    });
    const connections = [];
    t.after(async () => {
      for (const socket of connections) socket.disconnect();
      if (server.exitCode === null && !server.signalCode) {
        const exited = once(server, "exit");
        server.kill();
        await exited;
      }
    });
    const [line] = await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => {
        throw Error("Server exited before startup");
      }),
    ]);
    const url = "http://127.0.0.1:" + line.toString().match(/port (\d+)/)[1];
    const response = await fetch(url);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Beacon Drift/);

    async function client(name, code) {
      const socket = io(url, { transports: ["websocket"], forceNew: true });
      connections.push(socket);
      const view = { socket, state: undefined };
      socket.on("state", (s) => {
        view.state = s;
      });
      await once(socket, "connect");
      const result = await socket
        .timeout(2000)
        .emitWithAck("join", { name, code });
      return Object.assign(view, { result });
    }
    const a = await client("Gio", "apcida");
    assert.deepEqual(a.result, { ok: true });
    const invalid = await client("Invalid", "bad room");
    assert.ok(invalid.result.error);
    const other = await client("Solo", "OTHER");
    const b = await client("Rival", "APCIDA");
    const players = (state) => state.players.length === 2;
    await until(
      () => a.state && b.state && players(a.state) && players(b.state),
      "two pilots",
    );
    assert.equal(other.state.players.length, 1);
    assert.equal(a.state.host, a.socket.id);
    b.socket.emit("restart");
    a.socket.emit("move", { x: 1, z: 0 });
    const pos = (view, id) => view.state.players.find((p) => p.id === id);
    await until(
      () => pos(b, a.socket.id).score === 1,
      "first beacon reflected on rival screen",
    );
    assert.equal(b.state.round, 1);
    await until(() => pos(a, a.socket.id).x > 3, "pilot approaching rival");
    a.socket.emit("move", { x: 0, z: 0 });
    a.socket.emit("pulse");
    await until(
      () => pos(b, b.socket.id).x > 6.5 && pos(a, b.socket.id).x > 6.5,
      "pulse pushes rival on both clients",
    );
    // Follow the actual randomized beacon until the server declares a winner.
    const seek = setInterval(() => {
      const { beacon } = a.state,
        p = pos(a, a.socket.id);
      a.socket.emit("move", { x: beacon.x - p.x, z: beacon.z - p.z });
    }, 30);
    try {
      await until(() => b.state.winner === "Gio", "five-beacon win", 22000);
    } finally {
      clearInterval(seek);
    }
    assert.equal(pos(b, a.socket.id).score, 5);
    a.socket.emit("restart");
    await until(() => b.state.round === 2, "synchronized restart");
    assert.equal(b.state.winner, null);
    assert.deepEqual(
      b.state.players.map((p) => p.score),
      [0, 0],
    );
    assert.deepEqual(b.state.beacon, { x: 0, z: 0 });
    a.socket.disconnect();
    await until(
      () => b.state.players.length === 1 && b.state.host === b.socket.id,
      "host transfer",
    );
    const back = await client("Gio", "APCIDA");
    await until(() => back.state?.players.length === 2, "rejoin");
    assert.equal(pos(back, back.socket.id).score, 0);
    assert.equal(other.state.code, "OTHER");
    assert.equal(other.state.round, 1);
    for (let index = 0; index < 6; index++) {
      const member = await client("Pilot " + index, "APCIDA");
      assert.deepEqual(member.result, { ok: true });
    }
    await until(
      () => b.state.players.length === 8,
      "eight simultaneous pilots",
    );
    const overflow = await client("Ninth", "APCIDA");
    assert.match(overflow.result.error, /full/);
  },
);
