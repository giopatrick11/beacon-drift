import "./style.css";
import { io } from "socket.io-client";
import { makeScene } from "./scene";
import { colors, type Arena } from "./types";

const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const canvas = document.querySelector("canvas")!;
let stage: ReturnType<typeof makeScene> | undefined;
try {
  stage = makeScene(canvas);
} catch {
  get("graphicsError").hidden = false;
}
const socket = io({ autoConnect: false });
const join = get<HTMLButtonElement>("join");
const nameField = get<HTMLInputElement>("name");
const codeField = get<HTMLInputElement>("code");
const notice = get("notice");
const lobby = get<HTMLFormElement>("lobby");
let membership: { name: string; code: string } | undefined;
let active = false;
let lastRoster = "";
const held = new Map<string, string>();
function move() {
  if (!active || !socket.connected) return;
  const values = new Set(held.values());
  socket.emit("move", {
    x: Number(values.has("right")) - Number(values.has("left")),
    z: Number(values.has("down")) - Number(values.has("up")),
  });
}
function release() {
  held.clear();
  move();
}
function enter() {
  if (!membership || !socket.connected) return;
  join.disabled = true;
  const connectionId = socket.id;
  socket
    .timeout(5000)
    .emit(
      "join",
      membership,
      (timeout: Error | null, response?: { error?: string }) => {
        if (socket.id !== connectionId) return;
        if (timeout || response?.error) {
          notice.textContent = response?.error ?? "Join timed out. Try again.";
          membership = undefined;
          socket.disconnect().connect();
        }
      },
    );
}
function showLobby() {
  active = false;
  held.clear();
  lastRoster = "";
  lobby.hidden = false;
  get("room").hidden = true;
  get("pad").hidden = true;
  get("round").textContent = "Arena preview";
  get("pilots").textContent = "2–8 pilots";
  stage?.setState();
}
socket.on("connect", () => {
  get("network").classList.add("online");
  get("network").textContent = "Server online";
  join.disabled = !stage;
  if (membership) enter();
});
socket.on("connect_error", () => {
  get("network").textContent = "Connecting to server…";
  join.disabled = true;
});
socket.on("disconnect", () => {
  showLobby();
  join.disabled = true;
  get("network").classList.remove("online");
  get("network").textContent = "Disconnected";
  if (membership)
    notice.textContent = "Connection lost. Rejoining as a new pilot…";
});
socket.on("state", (s: Arena) => {
  if (!membership) return;
  const entering = !active;
  active = true;
  stage?.setState(s);
  lobby.hidden = true;
  get("room").hidden = false;
  get("pad").hidden = false;
  if (entering) canvas.focus({ preventScroll: true });
  get("roomCode").textContent = "Room / " + s.code;
  get("round").textContent = "Round " + s.round;
  get("pilots").textContent = s.players.length + " / 8 pilots";
  get("restart").hidden = s.host !== socket.id;
  const ranks = s.players
    .slice()
    .sort((a, b) => b.score - a.score || a.slot - b.slot);
  const roster = JSON.stringify(
    ranks.map((p) => [p.id, p.name, p.score, p.slot]),
  );
  if (roster !== lastRoster) {
    lastRoster = roster;
    get("ranks").replaceChildren(
      ...ranks.map((p) => {
        const row = document.createElement("li"),
          dot = document.createElement("i"),
          score = document.createElement("strong");
        dot.style.background = colors[p.slot];
        score.textContent = String(p.score);
        row.append(
          dot,
          document.createTextNode(
            p.name + (p.id === socket.id ? " (you)" : ""),
          ),
          score,
        );
        return row;
      }),
    );
  }
  const status = s.winner
    ? s.winner + " wins! The host can restart the round."
    : s.players.length < 2
      ? "Waiting for another pilot. Share room " + s.code + "."
      : "Race to " + s.goal + ". Pulse recharges in 1.4 seconds.";
  if (notice.textContent !== status) notice.textContent = status;
});
socket.on("pulse", (p) => stage?.pulse(p));
lobby.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!stage || !socket.connected) return;
  membership = {
    name: nameField.value.trim(),
    code: codeField.value.trim().toUpperCase(),
  };
  notice.textContent = "Joining room…";
  enter();
});
get("restart").onclick = () => {
  release();
  socket.emit("restart");
  canvas.focus({ preventScroll: true });
};
get("leave").onclick = () => {
  membership = undefined;
  notice.textContent = "";
  socket.disconnect().connect();
  nameField.focus();
};
const keys: Record<string, string> = {
  KeyW: "up",
  ArrowUp: "up",
  KeyS: "down",
  ArrowDown: "down",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
};
window.addEventListener("keydown", (e) => {
  if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "Space") {
    if (document.activeElement instanceof HTMLButtonElement) return;
    e.preventDefault();
    if (!e.repeat) socket.emit("pulse");
  } else if (keys[e.code]) {
    e.preventDefault();
    if (!held.has(e.code)) {
      held.set(e.code, keys[e.code]);
      move();
    }
  }
});
window.addEventListener("keyup", (e) => {
  if (held.delete(e.code)) move();
});
window.addEventListener("blur", release);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) release();
});
for (const button of document.querySelectorAll<HTMLButtonElement>(
  "[data-dir]",
)) {
  button.onpointerdown = (e) => {
    button.setPointerCapture(e.pointerId);
    held.set("touch" + e.pointerId, button.dataset.dir!);
    move();
  };
  button.onlostpointercapture = (e) => {
    held.delete("touch" + e.pointerId);
    move();
  };
}
get("pulse").onclick = () => socket.emit("pulse");
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  membership = undefined;
  socket.disconnect();
  get("graphicsError").textContent =
    "Graphics connection lost. Reload this page to rejoin.";
  get("graphicsError").hidden = false;
});
socket.connect();
