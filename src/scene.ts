import * as T from "three";
import { colors, type Arena } from "./types";

const material = (color: T.ColorRepresentation, glow = false) =>
  glow
    ? new T.MeshBasicMaterial({ color })
    : new T.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8 });
function mesh(
  geometry: T.BufferGeometry,
  mat: T.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const object = new T.Mesh(geometry, mat);
  object.position.set(x, y, z);
  return object;
}
function ring(radius: number, width: number, mat: T.Material) {
  const circle = mesh(new T.RingGeometry(radius - width, radius, 64), mat);
  circle.rotation.x = -Math.PI / 2;
  return circle;
}
function makeSkimmer(slot: number) {
  const ship = new T.Group();
  const hull = mesh(
    new T.OctahedronGeometry(1),
    material(colors[slot]),
    0,
    0.3,
  );
  hull.scale.set(0.31, 0.32, 0.71);
  ship.add(hull);
  const wingMat = material("#748ca4");
  for (const side of [-1, 1]) {
    const wing = mesh(
      new T.OctahedronGeometry(1),
      wingMat,
      side * 0.28,
      0.21,
      0.16,
    );
    wing.scale.set(0.14, 0.13, 0.44);
    wing.rotation.y = side * 0.32;
    ship.add(wing);
    const jet = mesh(
      new T.OctahedronGeometry(1),
      material(colors[slot], true),
      side * 0.38,
      0.2,
      0.5,
    );
    jet.scale.set(0.07, 0.07, 0.21);
    ship.add(jet);
  }
  ship.add(ring(0.58, 0.027, material(colors[slot], true)));
  return ship;
}

export function makeScene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera();
  camera.position.set(0, 16, 11);
  camera.lookAt(0, 0, 0);
  scene.add(new T.HemisphereLight(0xddfaff, 0x35516c, 1.8));
  const sun = new T.DirectionalLight(0xbdffe8, 2.5);
  sun.position.set(-6, 9, -5);
  scene.add(sun);

  scene.add(
    mesh(new T.BoxGeometry(18, 0.65, 10.6), material("#1a3b46"), 0, -0.4),
  );
  const grid = new T.GridHelper(18, 18, 0x377168, 0x416568);
  grid.scale.z = 10.6 / 18;
  grid.position.y = -0.06;
  scene.add(grid);
  const edgeMat = material("#88c9b0", true);
  for (const side of [-1, 1]) {
    scene.add(
      mesh(new T.BoxGeometry(18, 0.035, 0.04), edgeMat, 0, 0, side * 5.28),
    );
    scene.add(mesh(new T.BoxGeometry(0.04, 0.035, 10.6), edgeMat, side * 8.98));
    for (let x = -8; x <= 8; x += 1) {
      scene.add(
        mesh(
          new T.BoxGeometry(0.09, 0.025, x % 2 ? 0.12 : 0.26),
          edgeMat,
          x,
          0,
          side * 5.04,
        ),
      );
    }
  }
  scene.add(ring(1.8, 0.025, material("#375e62", true)));
  // Faceted islands frame the playing field outside its navigable boundary.
  const stone = material("#324b62");
  const ice = material("#83aaac");
  for (const [x, z, size] of [
    [-8, -6, 1.35],
    [-6.8, -6.1, 0.85],
    [7.8, -6.2, 1.6],
    [9.1, -5.6, 0.7],
    [-9.1, 4.8, 0.8],
    [8.8, 5.8, 0.9],
  ]) {
    const island = mesh(new T.IcosahedronGeometry(size, 0), stone, x, -0.7, z);
    island.scale.set(1.35, 1.2, 0.95);
    island.rotation.y = x;
    scene.add(island);
    const shard = mesh(
      new T.OctahedronGeometry(size * 0.42),
      ice,
      x,
      size * 0.35,
      z,
    );
    shard.scale.set(0.7, 1.6, 0.8);
    scene.add(shard);
  }
  const signal = new T.Group();
  const crystal = mesh(
    new T.OctahedronGeometry(0.48),
    material("#ffcb62"),
    0,
    0.78,
  );
  crystal.scale.y = 1.55;
  const halo = ring(0.93, 0.045, material("#fbd87b", true));
  signal.add(crystal, halo);
  scene.add(signal);
  const ships = new Map<string, T.Group>();
  const ripples: { object: T.Mesh; born: number }[] = [];
  let state: Arena | undefined;
  let fittedWidth = 0,
    fittedHeight = 0;
  const start = performance.now();

  function draw(now: number) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w !== fittedWidth || h !== fittedHeight) {
      fittedWidth = w;
      fittedHeight = h;
      renderer.setSize(w, h, false);
      const aspect = w / Math.max(1, h);
      const half = Math.max(5.95, 10.65 / aspect);
      Object.assign(camera, {
        left: -half * aspect,
        right: half * aspect,
        top: half,
        bottom: -half,
        near: 0.1,
        far: 80,
      });
      camera.updateProjectionMatrix();
    }
    const t = (now - start) / 1000;
    crystal.rotation.y = t;
    crystal.position.y = 0.78 + 0.1 * Math.sin(t * 2.2);
    halo.scale.setScalar(1 + 0.09 * Math.sin(3 * t));
    signal.position.set(state?.beacon.x ?? 0, 0.035, state?.beacon.z ?? 0);
    const preview = [
      {
        id: "preview1",
        slot: 0,
        x: -3.5 + Math.sin(t * 0.45) * 1.4,
        z: 1.15 + Math.cos(t * 0.45),
      },
      {
        id: "preview2",
        slot: 1,
        x: 3.7 + Math.cos(t * 0.4),
        z: -1.5 + Math.sin(t * 0.4),
      },
    ];
    const players = state?.players ?? preview;
    for (const [id, ship] of ships) {
      if (!players.some((p) => p.id === id)) {
        scene.remove(ship);
        ship.traverse((obj) => {
          if (obj instanceof T.Mesh) {
            obj.geometry.dispose();
            obj.material.dispose();
          }
        });
        ships.delete(id);
      }
    }
    for (const p of players) {
      let ship = ships.get(p.id);
      if (!ship) {
        ship = makeSkimmer(p.slot);
        ship.position.set(p.x, 0.035, p.z);
        ships.set(p.id, ship);
        scene.add(ship);
      }
      const dx = p.x - ship.position.x,
        dz = p.z - ship.position.z;
      if (Math.hypot(dx, dz) > 0.004) ship.rotation.y = Math.atan2(-dx, -dz);
      ship.position.x += dx * 0.48;
      ship.position.z += dz * 0.48;
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const { object, born } = ripples[i];
      const age = (now - born) / 430;
      if (age >= 1) {
        scene.remove(object);
        object.geometry.dispose();
        (object.material as T.Material).dispose();
        ripples.splice(i, 1);
      } else object.scale.setScalar(0.1 + age * 2.6);
    }
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(draw);
  return {
    setState(next?: Arena) {
      state = next;
    },
    pulse(p: { x: number; z: number; slot: number }) {
      const object = ring(1, 0.055, material(colors[p.slot], true));
      object.position.set(p.x, 0.07, p.z);
      ripples.push({ object, born: performance.now() });
      scene.add(object);
    },
  };
}
