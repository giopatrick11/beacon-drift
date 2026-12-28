const SPAWNS = [
  [-5, 0],
  [5, 0],
  [0, -3],
  [0, 3],
  [-5, -3],
  [5, 3],
  [5, -3],
  [-5, 3],
];
const GOAL = 5;
const DT = 1 / 25;
const clamp = (n, limit) => Math.max(-limit, Math.min(limit, n));

export function attachArena(io) {
  const rooms = new Map();

  function reset(room) {
    room.round++;
    room.winner = null;
    room.beacon = { x: 0, z: 0 };
    for (const p of room.players.values()) {
      [p.x, p.z] = SPAWNS[p.slot];
      Object.assign(p, { dx: 0, dz: 0, score: 0, pulseAt: 0 });
    }
  }

  function publish(room) {
    io.to(room.code).emit("state", {
      code: room.code,
      host: room.players.keys().next().value,
      round: room.round,
      winner: room.winner,
      goal: GOAL,
      beacon: room.beacon,
      players: Array.from(
        room.players.values(),
        ({ id, name, x, z, score, slot }) => ({ id, name, x, z, score, slot }),
      ),
    });
  }

  io.on("connection", (socket) => {
    let room, player;
    socket.on("join", (data, reply) => {
      if (typeof reply !== "function") return;
      if (room) return reply({ error: "Leave your current room first." });
      const name = typeof data?.name === "string" ? data.name.trim() : "";
      const code =
        typeof data?.code === "string" ? data.code.trim().toUpperCase() : "";
      if (!name || name.length > 18 || !/^[A-Z0-9-]{1,12}$/.test(code))
        return reply({
          error:
            "Use a name of 1–18 characters and a room of 1–12 letters, numbers or hyphens.",
        });
      const next = rooms.get(code) ?? {
        code,
        players: new Map(),
        beacon: { x: 0, z: 0 },
        round: 1,
        winner: null,
      };
      if (next.players.size >= SPAWNS.length)
        return reply({ error: "Room full. Choose another code." });
      const used = new Set(Array.from(next.players.values(), (p) => p.slot));
      const slot = SPAWNS.findIndex((_, index) => !used.has(index));
      const [x, z] = SPAWNS[slot];
      room = next;
      player = {
        id: socket.id,
        name,
        slot,
        x,
        z,
        dx: 0,
        dz: 0,
        score: 0,
        pulseAt: 0,
      };
      rooms.set(code, room);
      room.players.set(socket.id, player);
      socket.join(code);
      reply({ ok: true });
      publish(room);
    });

    socket.on("move", (input) => {
      if (!player || !Number.isFinite(input?.x) || !Number.isFinite(input?.z))
        return;
      const length = Math.max(1, Math.hypot(input.x, input.z));
      player.dx = input.x / length;
      player.dz = input.z / length;
    });

    socket.on("pulse", () => {
      const now = Date.now();
      if (
        !room ||
        room.players.size < 2 ||
        room.winner ||
        now - player.pulseAt < 1400
      )
        return;
      player.pulseAt = now;
      for (const other of room.players.values()) {
        if (other === player) continue;
        const dx = other.x - player.x,
          dz = other.z - player.z;
        const distance = Math.hypot(dx, dz);
        if (distance >= 2.7) continue;
        other.x = clamp(other.x + (distance ? dx / distance : 1) * 2, 8.2);
        other.z = clamp(other.z + (distance ? dz / distance : 0) * 2, 4.5);
      }
      io.to(room.code).emit("pulse", {
        x: player.x,
        z: player.z,
        slot: player.slot,
      });
      publish(room);
    });

    socket.on("restart", () => {
      if (!room || room.players.keys().next().value !== socket.id) return;
      reset(room);
      publish(room);
    });
    socket.on("disconnect", () => {
      if (!room) return;
      room.players.delete(socket.id);
      if (!room.players.size) rooms.delete(room.code);
      else {
        if (room.players.size === 1) {
          const remaining = room.players.values().next().value;
          remaining.dx = remaining.dz = 0;
        }
        publish(room);
      }
    });
  });

  const timer = setInterval(() => {
    for (const room of rooms.values()) {
      if (room.players.size < 2 || room.winner) continue;
      for (const p of room.players.values()) {
        p.x = clamp(p.x + p.dx * 5.5 * DT, 8.2);
        p.z = clamp(p.z + p.dz * 5.5 * DT, 4.5);
      }
      const collector = Array.from(room.players.values()).find(
        (p) => Math.hypot(p.x - room.beacon.x, p.z - room.beacon.z) < 0.72,
      );
      if (collector) {
        collector.score++;
        if (collector.score === GOAL) room.winner = collector.name;
        else {
          // Place the next beacon on the opposite half to keep it clear of the collector.
          room.beacon = {
            x: (collector.x > 0 ? -1 : 1) * (2.4 + Math.random() * 5),
            z: Math.random() * 7 - 3.5,
          };
        }
      }
      publish(room);
    }
  }, 1000 * DT);
  return () => clearInterval(timer);
}
