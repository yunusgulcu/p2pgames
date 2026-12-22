import { useEffect, useRef } from "react";
import {
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  Plane,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { ALL } from "./rules";
import { clatter, ting } from "./clatter";
import { BIG, CUP as IN_CUP, LIFT, wayOut } from "./wayOut";
import {
  CAGE,
  HOLDER,
  RADIUS,
  balls,
  fill,
  frame as move,
  step,
  takeNear,
} from "./drum";

// Tombala's cage in 3D (index.jsx; the SVG one, Cage.jsx, stands in while
// three.js loads and where there's no WebGL): a ball of wire on its axle
// between two posts, on a board, a crank on its right, the balls not drawn
// yet tumbling inside as it turns (drum.js, whose axle, its z, is the x
// here: its x, y, z are z, y, -x), each with its number. It turns with its
// `crank` (crank.js), here or on another page. On it the holder, a small cup
// with room for one ball, hung on two pegs in a ring of the wire, so it faces
// up all the way round: the crank's `pick` drops into it down among the
// balls, and, out (`out`, the numbers out of the cage), rolls from it at the
// top over the front into the cup on the stand and sits there, big, till the
// next; at once if it's to be `still`. It's heard as it goes (clatter.js), at
// `volume`. It draws only while something moves. The canvas carries the
// axle's hub, where the crank turns (`data-axle`), and `handAt`, for the
// hand that turns it.
const ROLL_MS = 900;
const WIRE = 0.016;
const R = CAGE + WIRE;
const POST = R + 0.3;
const FLOOR = -R - 0.42;
const HUB = new Vector3(POST + 0.2, 0, 0);
const ARM = 0.5;
const CUP = new Vector3(0, ...IN_CUP);
// how long a ball takes to drop in the holder
const DROP_MS = 150;
// a ball in it no longer the crank's pick is out, if the game hears of it in
// this long, or else goes back to the others
const LOST_MS = 500;
// the balls lie still when the fastest is slower than REST (units a second)
const REST = 0.1;
const UP = new Vector3(0, 1, 0);
// the balls' numbers, ten across, nine down: each twice round its ball's
// middle, a cell as wide as twice its height as a sphere's map needs
function numbers() {
  const c = document.createElement("canvas");
  c.width = 2560;
  c.height = 1152;
  const x = c.getContext("2d");
  x.fillStyle = "#fdf6e3";
  x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = "#b71c1c";
  x.font = "bold 72px system-ui, sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  for (let i = 0; i < ALL; i++)
    for (const u of [64, 192])
      x.fillText(
        String(i + 1),
        (i % 10) * 256 + u,
        Math.floor(i / 10) * 128 + 66,
      );
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function build(canvas, crank) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  // a room for the metal and the balls to reflect, the felt's green from
  // below, and a lamp over the table, whose shadows fall on all of it
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const lit = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = lit.texture;
  scene.environmentIntensity = 0.3;
  scene.add(new HemisphereLight(0xfff8e1, 0x1b5e20, 0.6));
  const sun = new DirectionalLight(0xfff4e0, 2.6);
  sun.position.set(2.5, 6, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.002;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, {
    left: -2.6,
    right: 2.6,
    top: 2.6,
    bottom: -2.6,
    near: 1,
    far: 14,
  });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  // the cage's wire red, its axle and crank steel
  const wire = new MeshStandardMaterial({
    color: 0xb71c1c,
    metalness: 0.35,
    roughness: 0.35,
  });
  const steel = new MeshStandardMaterial({
    color: 0xc3c8cc,
    metalness: 0.9,
    roughness: 0.25,
  });
  const brass = new MeshStandardMaterial({
    color: 0xd9ae45,
    metalness: 0.9,
    roughness: 0.24,
  });
  const redWood = new MeshStandardMaterial({
    color: 0x8e1f1a,
    roughness: 0.45,
  });
  const black = new MeshStandardMaterial({ color: 0x161616, roughness: 0.6 });
  const map = numbers();
  const ivory = new MeshStandardMaterial({ map, roughness: 0.3 });
  const rod = (a, b, r, material, r2 = r) => {
    const along = new Vector3().subVectors(b, a);
    const m = new Mesh(
      new CylinderGeometry(r2, r, along.length(), 12),
      material,
    );
    m.position.addVectors(a, b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, along.normalize());
    return m;
  };
  // turned on a lathe: its outline, [out, up] from the bottom
  const turned = (outline, material) =>
    new Mesh(
      new LatheGeometry(
        outline.map(([x, y]) => new Vector2(x, y)),
        40,
      ),
      material,
    );
  // a cup's outline round a ball `r` across its middle: up the outside from
  // its foot, over the lip, down the inside to the bottom, `open` how far
  // up the ball it comes (a half: its middle), its wall `thick`
  const bowl = (r, thick, open) => {
    const arc = (at, k) => {
      const a = (k * open * Math.PI) / 10;
      return [at * Math.sin(a), -at * Math.cos(a)];
    };
    const steps = [...Array(11).keys()];
    return [
      ...steps.map((k) => arc(r + thick, k)),
      ...steps.map((k) => arc(r, 10 - k)),
    ];
  };

  // the cage: rings through the axle, a few across it, the holder's two
  // close in its middle, brass caps where the rings meet; the axle and
  // the crank turn with it, its red handle hanging at rest
  const drum = new Group();
  for (let k = 0; k < 12; k++) {
    // the two either side of the holder stop at its ring, clear of the cup
    // as it swings: a gap at the top, half round from it for the last one
    const gap = k === 0 || k === 11 ? 0.16 : 0;
    const ring = new Mesh(
      new TorusGeometry(R, WIRE, 6, 96, 2 * Math.PI - 2 * gap),
      wire,
    );
    ring.rotation.x = ((k + 0.5) * Math.PI) / 12;
    ring.rotation.z = (k === 11 ? -Math.PI / 2 : Math.PI / 2) + gap;
    drum.add(ring);
  }
  // across it, and a bead of solder wherever two wires cross
  const across = [-0.6, -HOLDER.ring / R, HOLDER.ring / R, 0.6];
  const beads = new InstancedMesh(
    new SphereGeometry(WIRE * 1.7, 8, 6),
    wire,
    across.length * 24,
  );
  across.forEach((f, n) => {
    const x = f * R;
    const r = Math.sqrt(R * R - x * x);
    const ring = new Mesh(new TorusGeometry(r, WIRE, 6, 96), wire);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = x;
    drum.add(ring);
    for (let k = 0; k < 24; k++) {
      const a = ((k + 0.5) * Math.PI) / 12;
      beads.setMatrixAt(
        n * 24 + k,
        new Matrix4().makeTranslation(x, r * Math.cos(a), r * Math.sin(a)),
      );
    }
  });
  drum.add(beads);
  // the caps, a collar out to the axle
  for (const side of [-1, 1]) {
    const cap = turned(
      [
        [0.13, -0.03],
        [0.13, 0],
        [0.11, 0.03],
        [0.06, 0.05],
        [0.055, 0.13],
        [0.03, 0.14],
      ],
      brass,
    );
    cap.position.x = side * R;
    cap.rotation.z = (-side * Math.PI) / 2;
    drum.add(cap);
  }
  // the axle and the crank, one bar bent twice
  drum.add(rod(new Vector3(-POST - 0.12, 0, 0), HUB, 0.035, steel));
  const grip = HUB.x + 0.16;
  const bar = new CatmullRomCurve3(
    [
      [HUB.x - 0.08, 0],
      [HUB.x - 0.02, 0],
      [HUB.x + 0.03, -0.05],
      [HUB.x + 0.03, -0.12],
      [HUB.x + 0.03, 0.12 - ARM],
      [HUB.x + 0.03, 0.05 - ARM],
      [HUB.x + 0.08, -ARM],
      [grip, -ARM],
    ].map(([x, y]) => new Vector3(x, y, 0)),
    false,
    "catmullrom",
    0.2,
  );
  drum.add(new Mesh(new TubeGeometry(bar, 60, 0.032, 12), steel));
  // its handle, turned wood between two brass rings, brighter under the mouse
  const gripWood = redWood.clone();
  const handle = turned(
    [
      [0, 0],
      [0.05, 0],
      [0.06, 0.04],
      [0.075, 0.16],
      [0.07, 0.3],
      [0.058, 0.4],
      [0.066, 0.46],
      [0.06, 0.52],
      [0.035, 0.55],
      [0, 0.555],
    ],
    gripWood,
  );
  handle.position.set(grip, -ARM, 0);
  handle.rotation.z = -Math.PI / 2;
  drum.add(handle);
  const ferrule = rod(
    new Vector3(grip - 0.02, -ARM, 0),
    new Vector3(grip + 0.03, -ARM, 0),
    0.062,
    brass,
  );
  drum.add(ferrule);
  // the holder, at the top as the crank hangs: its ring part of the cage's
  // wire, and in it the cup on its two pegs, turned back as the drum turns
  // (frame), its weight under them
  const rim = new Mesh(
    new TorusGeometry(HOLDER.ring, WIRE * 1.4, 10, 48),
    wire,
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = HOLDER.at;
  drum.add(rim);
  const holder = new Group();
  holder.position.y = HOLDER.at;
  const lip = new Mesh(
    new TorusGeometry(HOLDER.wide - 0.005, 0.014, 10, 40),
    brass,
  );
  lip.rotation.x = Math.PI / 2;
  holder.add(turned(bowl(HOLDER.wide - 0.015, 0.02, 0.5), brass), lip);
  for (const side of [-1, 1])
    holder.add(
      rod(
        new Vector3(side * HOLDER.wide, 0, 0),
        new Vector3(side * (HOLDER.ring + 0.035), 0, 0),
        0.018,
        steel,
      ),
    );
  drum.add(holder);
  scene.add(drum);

  // the stand: a red post each side on a foot, a brass bearing on each for
  // the axle, the black board, the cup on it in front, as round as the ball
  // it holds
  for (const x of [-POST, POST]) {
    const post = new Mesh(
      new RoundedBoxGeometry(0.17, -FLOOR + 0.1, 0.2, 3, 0.04),
      redWood,
    );
    post.position.set(x, (FLOOR + 0.1) / 2, 0);
    const foot = new Mesh(
      new RoundedBoxGeometry(0.32, 0.12, 0.46, 3, 0.04),
      redWood,
    );
    foot.position.set(x, FLOOR + 0.04, 0);
    const bearing = rod(
      new Vector3(x - 0.11, 0, 0),
      new Vector3(x + 0.11, 0, 0),
      0.075,
      brass,
    );
    scene.add(post, foot, bearing);
  }
  const board = new Mesh(
    new RoundedBoxGeometry(2 * POST + 0.4, 0.14, 1.75, 4, 0.05),
    black,
  );
  board.position.set(0, FLOOR - 0.07, 0.45);
  scene.add(board);
  const cup = turned(
    [
      [0, -0.3],
      [0.2, -0.3],
      [0.2, -0.285],
      [0.12, -0.27],
      ...bowl(BIG * RADIUS + 0.01, 0.022, 0.36).slice(3),
    ],
    brass,
  );
  cup.position.copy(CUP);
  scene.add(cup);

  // what has to show: the drum and its stand, the crank and the holder all
  // the way round, the ball drawn on its way out
  const points = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const at = o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position;
    for (let i = 0; at && i < at.count; i += 5)
      points.push(
        new Vector3().fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld),
      );
  });
  for (let k = 0; k < 24; k++) {
    const [y, z] = [Math.cos((k * Math.PI) / 12), Math.sin((k * Math.PI) / 12)];
    points.push(
      new Vector3(grip + 0.56, (ARM + 0.08) * y, (ARM + 0.08) * z),
      new Vector3(HOLDER.ring, (R + HOLDER.wide) * y, (R + HOLDER.wide) * z),
      new Vector3(-HOLDER.ring, (R + HOLDER.wide) * y, (R + HOLDER.wide) * z),
    );
  }
  for (let t = 0.1; t < 1; t += 0.1) {
    const { up, front, size } = wayOut(0, t);
    points.push(new Vector3(0, up + RADIUS * size, front));
  }
  // from the front right, a little above, as near as shows it all, whatever
  // the shape of its box
  const from = new Vector3(4, 1.9, 5.6).normalize();
  const centre = new Vector3();
  let far = 8;
  const frameIt = () => {
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const seen = new Vector3();
    for (let k = 0; k < 8; k++) {
      camera.position.copy(centre).addScaledVector(from, far);
      camera.lookAt(centre);
      camera.updateMatrixWorld();
      const [lo, hi] = [new Vector2(9, 9), new Vector2(-9, -9)];
      for (const p of points) {
        seen.copy(p).project(camera);
        lo.min(seen);
        hi.max(seen);
      }
      // the middle of it to the middle, its longer way to the edges
      const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      centre
        .addScaledVector(
          right,
          ((lo.x + hi.x) / 2) * half * far * camera.aspect,
        )
        .addScaledVector(up, ((lo.y + hi.y) / 2) * half * far);
      far *= Math.max(hi.x - lo.x, hi.y - lo.y) / 2 / 0.98;
    }
  };

  // a ball for each number, its cell of the map round it
  const sphere = new SphereGeometry(RADIUS, 20, 14);
  const meshes = Array.from({ length: ALL }, (_, i) => {
    const g = sphere.clone();
    const uv = g.attributes.uv;
    const col = i % 10;
    const row = Math.floor(i / 10);
    for (let j = 0; j < uv.count; j++)
      uv.setXY(j, (col + uv.getX(j)) / 10, 1 - (row + 1 - uv.getY(j)) / 9);
    const m = new Mesh(g, ivory);
    m.quaternion.random();
    scene.add(m);
    return m;
  });
  const b = balls(ALL);
  const last = b.p.slice();
  scene.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  // the ball in the cup, its number to the camera
  const facing = new Object3D();
  facing.position.copy(CUP);

  // where the crank turns, for the hand on it, and its handle's end as it
  // hangs, for its keycap (tombala.float.css)
  const mark = () => {
    const at = (p) => {
      const v = p.clone().project(camera);
      return [(v.x + 1) / 2, (1 - v.y) / 2];
    };
    canvas.dataset.axle = at(HUB).join(" ");
    const [x, y] = at(new Vector3(grip + 0.56, -ARM, 0));
    const { style } = canvas.parentElement;
    style.setProperty("--grip-x", x);
    style.setProperty("--grip-y", y);
  };
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    frameIt();
    facing.lookAt(camera.position);
    if (cupped !== null && !roll) toCup(cupped);
    mark();
    wake();
  };
  const seen = new ResizeObserver(resize);
  seen.observe(canvas);

  let props = null;
  let volume = 0;
  // a point on the page as the camera sees it
  const ray = new Raycaster();
  const lookAt = (x, y) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new Vector2(
        ((x - r.left) / r.width) * 2 - 1,
        1 - ((y - r.top) / r.height) * 2,
      ),
      camera,
    );
    return ray.ray;
  };
  // where that is by the crank, as crank.js's hand is: on the circle its
  // handle makes, SEEN as wide as it looks from here, more or less
  const circle = new Plane(new Vector3(1, 0, 0), -(grip + 0.28));
  const hit = new Vector3();
  const SEEN = 0.75;
  canvas.handAt = (x, y) =>
    lookAt(x, y).intersectPlane(circle, hit)
      ? [(hit.z / ARM) * SEEN, -hit.y / ARM]
      : [0, 1];
  // the mouse over the handle: a hand to take it with, the wood brighter
  const over = (e) => {
    if (e.buttons || e.pointerType !== "mouse") return;
    handle.getWorldPosition(hit);
    hit.x += 0.28;
    const near =
      e.type !== "pointerleave" &&
      lookAt(e.clientX, e.clientY).distanceToPoint(hit) < 0.34;
    if (near === "grip" in canvas.dataset) return;
    if (near) canvas.dataset.grip = "";
    else delete canvas.dataset.grip;
    gripWood.emissive.setHex(near ? 0x4a0f08 : 0);
    wake();
  };
  canvas.addEventListener("pointermove", over);
  canvas.addEventListener("pointerleave", over);
  let raf = 0;
  let then = 0;
  let quiet = 0;
  const clock = { due: 0, at: 0, fast: 0 };
  let theta = 0;
  let roll = null;
  let cupped = null;
  // the ball in the holder: { i, at, from, lost: since when it's not `pick` }
  let held = null;
  const seat = new Vector3();
  const inHolder = () =>
    seat.set(0, Math.cos(theta), Math.sin(theta)).multiplyScalar(HOLDER.at);
  const roll3 = new Quaternion();
  const axis = new Vector3();

  const frame = (now) => {
    raf = 0;
    const dt = then ? Math.min((now - then) / 1000, 0.05) : 1 / 60;
    then = now;
    const target = (-crank.angle * Math.PI) / 180;
    // what comes over the network, a few times a second, smoothed
    theta += (target - theta) * (crank.near ? 1 : Math.min(1, dt * 18));
    const fast = move(b, clock, theta, dt);
    clatter(b.hits, volume);
    b.hits.length = 0;
    drum.rotation.x = theta;
    holder.rotation.x = -theta;
    if (held && held.i !== crank.pick - 1) held.lost ??= now;
    else if (held) held.lost = null;
    if (held?.lost && (crank.pick || now - held.lost > LOST_MS)) {
      const { x, y, z } = inHolder().multiplyScalar(0.8);
      b.p.set([-z, y, x], 3 * held.i);
      b.q.set([-z, y, x], 3 * held.i);
      b.on[held.i] = 1;
      held = null;
    }
    if (!held && b.on[crank.pick - 1]) {
      const i = crank.pick - 1;
      const low = takeNear(b, i, theta);
      [meshes[i].quaternion, meshes[low].quaternion].reduce((a, c) => {
        const was = a.clone();
        a.copy(c);
        c.copy(was);
      });
      last.set(b.p);
      held = { i, at: now, from: new Vector3().fromArray(b.p, 3 * i) };
      held.from.set(held.from.z, held.from.y, -held.from.x);
    }
    if (held)
      meshes[held.i].position.lerpVectors(
        held.from,
        inHolder(),
        Math.min((now - held.at) / DROP_MS, 1),
      );
    for (let i = 0; i < ALL; i++) {
      if (!b.on[i]) continue;
      const m = meshes[i];
      const a = 3 * i;
      m.position.set(b.p[a + 2], b.p[a + 1], -b.p[a]);
      // rolled as far as it went, as along a floor
      const dx = b.p[a + 2] - last[a + 2];
      const dz = last[a] - b.p[a];
      const len = Math.hypot(dx, dz);
      if (len > 1e-5) {
        roll3.setFromAxisAngle(axis.set(dz / len, 0, -dx / len), len / RADIUS);
        m.quaternion.premultiply(roll3);
      }
    }
    last.set(b.p);
    if (roll) {
      const t = Math.min((now - roll.at) / ROLL_MS, 1);
      const m = meshes[roll.i];
      // out of the holder, going on with it till it's clear (round from the
      // top, either way), over the front and down
      if (t < LIFT || roll.angle === undefined)
        roll.angle = Math.atan2(Math.sin(theta), Math.cos(theta));
      const { up, front, size } = wayOut(roll.angle, t);
      m.position.set(0, up, front);
      m.scale.setScalar(size);
      m.quaternion.slerpQuaternions(roll.turned, facing.quaternion, t);
      if (t === 1) {
        roll = null;
        ting(0.5, volume);
      }
    }
    renderer.render(scene, camera);
    const moving =
      roll || held?.lost || Math.abs(target - theta) > 1e-3 || fast > REST;
    quiet = moving ? 0 : quiet + 1;
    if (quiet < 30) raf = requestAnimationFrame(frame);
    else then = 0;
  };
  const wake = () => {
    quiet = 0;
    if (props && !raf) raf = requestAnimationFrame(frame);
  };
  const hide = (i) => {
    meshes[i].visible = false;
    meshes[i].scale.setScalar(1);
  };
  const toCup = (i) => {
    const m = meshes[i];
    m.visible = true;
    m.position.copy(CUP);
    m.scale.setScalar(BIG);
    m.quaternion.copy(facing.quaternion);
  };

  crank.on.add(wake);

  return {
    // the numbers out
    set(next) {
      volume = next.volume;
      const first = !props;
      const before = props;
      if (!first && next.out.length === before.out.length) return;
      props = next;
      const out = new Set(next.out);
      const newest = next.out.at(-1) - 1;
      const back = first || next.out.length < before.out.length;
      if (back) {
        // a game begun, or this page come: the cage full of what's left,
        // settled, the last out in the cup
        roll = null;
        held = null;
        for (let i = 0; i < ALL; i++) {
          b.on[i] = out.has(i + 1) ? 0 : 1;
          if (b.on[i]) meshes[i].visible = true;
          else hide(i);
        }
        fill(b);
        for (let f = 0; f < 180; f++) step(b, theta, theta, 1 / 60);
        b.hits.length = 0;
        last.set(b.p);
        cupped = next.out.length ? newest : null;
        if (cupped !== null) toCup(cupped);
      } else
        for (let i = 0; i < ALL; i++) {
          if (!(b.on[i] || held?.i === i) || !out.has(i + 1)) continue;
          b.on[i] = 0;
          if (i !== newest) {
            hide(i);
            continue;
          }
          if (roll) toCup(roll.i);
          if (cupped !== null) hide(cupped);
          cupped = i;
          if (!next.still)
            roll = {
              i,
              at: performance.now(),
              turned: meshes[i].quaternion.clone(),
            };
          else toCup(i);
          held = null;
        }
      wake();
    },
    stop() {
      crank.on.delete(wake);
      cancelAnimationFrame(raf);
      seen.disconnect();
      scene.traverse((o) => o.geometry?.dispose());
      sphere.dispose();
      for (const m of [wire, steel, brass, redWood, black, ivory, gripWood])
        m.dispose();
      map.dispose();
      lit.dispose();
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}

export default function Cage3D({ out, crank, still, volume }) {
  const ref = useRef(null);
  const world = useRef(null);
  useEffect(() => {
    world.current = build(ref.current, crank);
    return () => world.current.stop();
  }, [crank]);
  useEffect(() => {
    world.current.set({ out, still, volume });
  }, [out, still, volume]);
  return <canvas ref={ref} className="tm-cage" aria-hidden="true" />;
}
