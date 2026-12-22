import { useEffect, useRef } from "react";
import {
  Box3,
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
  Quaternion,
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
import {
  CAGE,
  RADIUS,
  balls,
  fill,
  frame as move,
  step,
  takeLowest,
} from "./drum";

// Tombala's cage in 3D (index.jsx; the SVG one, Cage.jsx, stands in while
// three.js loads and where there's no WebGL): a ball of wire on its axle
// between two posts, on a board, a crank on its right, the balls not drawn
// yet tumbling inside as it turns (drum.js, whose axle, its z, is the x
// here: its x, y, z are z, y, -x), each with its number. It turns by
// `angle` (degrees, clockwise, its crank here or on another page) and, for
// a number drawn (`spin`, its ball `pick`), about TURNS times round in `ms`,
// till the holder is at the top: a small cup with room for one ball, hung on
// two pegs in a ring of the wire, so it faces up all the way round. That ball
// drops into it on its last way through the pile, and at the top rolls out of
// it over the front into the cup on the stand and sits there, big, till the next. It's heard as it goes (clatter.js), at `volume`. `out`: the numbers out of the cage. It draws only while
// something moves. Its axle's hub, where the crank turns, marked on the
// canvas (`data-axle`) for the hand that turns it.
const TURNS = 2;
const ROLL_MS = 700;
const WIRE = 0.016;
const R = CAGE + WIRE;
const POST = R + 0.3;
const FLOOR = -R - 0.42;
const HUB = new Vector3(POST + 0.2, 0, 0);
const ARM = 0.5;
const CUP = new Vector3(0, FLOOR + 0.3, 1.1);
// the holder: how wide its cup and the ring it swings in, where a ball in it
// (and its pegs) lies out from the axle,
// how long one takes to drop in, and what the ball out of it
// passes over on its way to the cup
const HELD = { wide: 0.15, ring: 0.21, at: R - 0.02 };
const DROP_MS = 150;
const OVER = new Vector3(0, 2.1, 1.6);
const BIG = 2.4;
// the balls lie still when the fastest is slower than REST (units a second)
const REST = 0.1;
const UP = new Vector3(0, 1, 0);
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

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

function build(canvas) {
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
  const across = [-0.6, -HELD.ring / R, HELD.ring / R, 0.6];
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
  // its handle, turned wood between two brass rings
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
    redWood,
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
  const rim = new Mesh(new TorusGeometry(HELD.ring, WIRE * 1.4, 10, 48), wire);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = HELD.at;
  drum.add(rim);
  const holder = new Group();
  holder.position.y = HELD.at;
  const lip = new Mesh(
    new TorusGeometry(HELD.wide - 0.005, 0.014, 10, 40),
    brass,
  );
  lip.rotation.x = Math.PI / 2;
  holder.add(turned(bowl(HELD.wide - 0.015, 0.02, 0.5), brass), lip);
  for (const side of [-1, 1])
    holder.add(
      rod(
        new Vector3(side * HELD.wide, 0, 0),
        new Vector3(side * (HELD.ring + 0.035), 0, 0),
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
    new RoundedBoxGeometry(2 * POST + 0.9, 0.16, 2.3, 4, 0.06),
    black,
  );
  board.position.set(0, FLOOR - 0.08, 0.3);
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

  // from the front right, a little above, as near as shows it all (its
  // box's corners inside the square frame)
  const box = new Box3().setFromObject(scene);
  const centre = box.getCenter(new Vector3());
  const from = new Vector3(4, 1.9, 5.6).normalize();
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (k) =>
      new Vector3(
        k & 1 ? box.max.x : box.min.x,
        k & 2 ? box.max.y : box.min.y,
        k & 4 ? box.max.z : box.min.z,
      ),
  );
  let far = 8;
  for (let k = 0; k < 4; k++) {
    camera.position.copy(centre).addScaledVector(from, far);
    camera.lookAt(centre);
    camera.updateMatrixWorld();
    const most = Math.max(
      ...corners.map((c) => {
        const v = c.clone().project(camera);
        return Math.max(Math.abs(v.x), Math.abs(v.y));
      }),
    );
    far *= most / 0.96;
  }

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
  facing.lookAt(camera.position);

  const hub = () => {
    const v = HUB.clone().project(camera);
    canvas.dataset.axle = `${(v.x + 1) / 2} ${(1 - v.y) / 2}`;
  };
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    hub();
    wake();
  };
  const seen = new ResizeObserver(resize);
  seen.observe(canvas);

  let props = null;
  let volume = 0;
  let raf = 0;
  let then = 0;
  let quiet = 0;
  const clock = { due: 0, at: 0, fast: 0 };
  let theta = 0;
  let extra = 0;
  let spin = null;
  let roll = null;
  let cupped = null;
  // the ball in the holder: { i, at, from }
  let held = null;
  const seat = new Vector3();
  const inHolder = () =>
    seat.set(0, Math.cos(theta), Math.sin(theta)).multiplyScalar(HELD.at);
  const roll3 = new Quaternion();
  const axis = new Vector3();

  const frame = (now) => {
    raf = 0;
    const dt = then ? Math.min((now - then) / 1000, 0.05) : 1 / 60;
    then = now;
    let target = (-props.angle * Math.PI) / 180 + extra;
    if (spin) {
      const t = Math.min((now - spin.at) / spin.ms, 1);
      target -= spin.by * ease(t);
      if (t === 1) {
        extra -= spin.by;
        spin = null;
      }
    }
    theta += (target - theta) * Math.min(1, dt * 18);
    const fast = move(b, clock, theta, dt);
    clatter(b.hits, volume);
    b.hits.length = 0;
    drum.rotation.x = theta;
    holder.rotation.x = -theta;
    // the holder's last time at the bottom: half a turn before it stops
    if (spin && !held && b.on[props.pick - 1] && theta < spin.end + Math.PI) {
      const i = props.pick - 1;
      const low = takeLowest(b, i);
      [meshes[i].quaternion, meshes[low].quaternion].reduce((a, c) => {
        const was = a.clone();
        a.copy(c);
        c.copy(was);
      });
      last.set(b.p);
      ting(0.25, volume);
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
      // out at the top and down the front: a curve by way of OVER
      const k = t * t;
      m.position
        .copy(roll.from)
        .multiplyScalar((1 - k) * (1 - k))
        .addScaledVector(OVER, 2 * k * (1 - k))
        .addScaledVector(CUP, k * k);
      m.scale.setScalar(1 + (BIG - 1) * t);
      m.quaternion.slerpQuaternions(roll.turned, facing.quaternion, t);
      if (t === 1) {
        roll = null;
        ting(0.5, volume);
      }
    }
    renderer.render(scene, camera);
    const moving =
      spin || roll || Math.abs(target - theta) > 1e-3 || fast > REST;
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

  return {
    // the numbers out, the crank's angle, a spin to start
    set(next) {
      volume = next.volume;
      const first = !props;
      const before = props;
      if (
        !first &&
        next.angle === before.angle &&
        next.spin === before.spin &&
        next.out.length === before.out.length
      )
        return;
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
          if (next.ms)
            roll = {
              i,
              at: performance.now(),
              from: inHolder().clone(),
              turned: meshes[i].quaternion.clone(),
            };
          else toCup(i);
          held = null;
        }
      if (next.spin && !before?.spin && !first) {
        // to the whole turn nearest TURNS on, the holder at the top
        const now = (-next.angle * Math.PI) / 180 + extra;
        const end = 2 * Math.PI * Math.round(now / (2 * Math.PI) - TURNS);
        spin = { at: performance.now(), ms: next.ms, by: now - end, end };
      }
      wake();
    },
    stop() {
      cancelAnimationFrame(raf);
      seen.disconnect();
      scene.traverse((o) => o.geometry?.dispose());
      sphere.dispose();
      for (const m of [wire, steel, brass, redWood, black, ivory]) m.dispose();
      map.dispose();
      lit.dispose();
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}

export default function Cage3D({ out, pick, angle, spin, ms, volume }) {
  const ref = useRef(null);
  const world = useRef(null);
  useEffect(() => {
    world.current = build(ref.current);
    return () => world.current.stop();
  }, []);
  useEffect(() => {
    world.current.set({ out, pick, angle, spin, ms, volume });
  }, [out, pick, angle, spin, ms, volume]);
  return (
    <canvas
      ref={ref}
      className={`tm-cage${spin ? " spin" : ""}`}
      aria-hidden="true"
    />
  );
}
