import express from "express";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { attachArena } from "./arena.js";

const app = express();
app.use(express.static(fileURLToPath(new URL("../dist/", import.meta.url))));
const http = createServer(app);
const io = new Server(http, { maxHttpBufferSize: 8192 });
const stop = attachArena(io);
http.on("close", stop);
http.listen(
  Number(process.env.PORT ?? 3000),
  process.env.HOST ?? "0.0.0.0",
  () => {
    console.log("Beacon Drift listening on port " + http.address().port);
  },
);
