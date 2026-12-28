# Beacon Drift

A 2–8 player WebGL2 arena for ITE 183 Lab 4, group APCIDA. Pilot a skimmer around Frost Basin, reach the gold beacon before your rivals, and use a short-range pulse to push them away. The first player to collect five beacons wins. A single Node process serves both the game and its multiplayer connection.

![Two connected test pilots in Frost Basin with synchronized standings](docs/arena.png)

## Install and run

Use Node.js 22.12 or newer and a browser with WebGL2 enabled. From this repository directory run:

```sh
npm ci
npm run build
npm start
```

Open **http://localhost:3000**. Enter a pilot name and room code. The first pilot creates the room and becomes host. The round starts when the second pilot joins. The animated lobby preview lets you check graphics before joining.

Use WASD or the arrow keys to steer. Press Space to pulse within 2.7 arena units. The pulse recharges in 1.4 seconds. Touch devices have directional buttons and a Pulse button. Match your skimmer color to the dot beside your name in the standings.

## Test with other players

1. Open two windows side by side and give the pilots distinct names. Use the same room code in both. Room codes ignore case.
2. Move one pilot toward the center. Both windows should show the movement, the collected point and the new beacon position.
3. Bring the skimmers close and press Space. Both windows should show the pulse ring and the rival’s displacement.
4. Collect five beacons. Check the same winner in both windows. Select **Restart round** on the host. Both scores return to zero, the beacon returns to the center, and the round number advances.
5. Close the host window. The remaining pilot becomes host. With one pilot the room pauses. Rejoin with the same code to resume. A disconnected pilot gets a new slot and score on re-entry. A brief network interruption attempts to rejoin automatically. Refreshing the page returns to the lobby.
6. Open a third window with a different room code. Its roster and score should be independent.

**Two devices.** Connect both to the same local network. Start the server once on the host. On the second device, open `http://HOST-LAN-IP:3000` using the host’s Wi-Fi IPv4 address. Join the same code. If the second device cannot connect, check that the host firewall permits Node on the local network and that Wi-Fi client isolation is off. Each device’s localhost points to itself.

**Automated test.** Run `npm test`. It type-checks the client, builds it, starts a temporary loopback server, and exercises independent WebSocket clients through the public Socket.IO events. It covers room validation and isolation, synchronized movement and scoring, pulse displacement, victory, host-only restart, disconnection, host transfer, re-entry, eight-player admission and room capacity enforcement.

## Project structure

| Path | Purpose |
| --- | --- |
| index.html, src/style.css | Lobby, arena, touch controls and standings |
| src/main.ts | Socket.IO lifecycle, keyboard and touch input, room state and UI |
| src/scene.ts | Three.js WebGL2 renderer, skimmers, beacon and pulse effects |
| server/index.js | Express static host and Socket.IO server |
| server/arena.js | Authoritative 25 Hz simulation, room membership, scoring and restart |
| test/arena.test.js | Live multi-client integration test |
| DEMO.md | Recording script and group checklist |

Clients send directions and pulse requests. The server clamps speed and boundaries, decides which pilot reached the beacon, and broadcasts each room’s state. Clients interpolate displayed positions between updates. Rooms and scores live in memory. An empty room is deleted, and restarting the server clears all rooms.

## Run on a host

Choose a Node host that supports long-lived connections and WebSocket upgrades. From this directory set the build command to `npm ci --include=dev && npm run build` and the start command to `npm start`. The server reads `PORT` (default 3000) and `HOST` (default 0.0.0.0). Serve the frontend and Socket.IO from the same origin. Use one server instance for this in-memory version. For a local-only demonstration set `HOST=127.0.0.1` before starting. GitHub stores the source. A running Node host supplies the multiplayer service.

## Course submission

Submit the GitHub URL for this directory’s repository and the recorded game demo link to the Lab 4 activity on MOLE by December 31, 2026 at 11:59 PM. Include every group member or their permitted stand-in in the demo. [Recording script and checklist](DEMO.md)
