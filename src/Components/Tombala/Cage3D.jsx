import { useEffect, useRef } from "react";
import {
  Box3,
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import { ALL } from "./rules";
import { CAGE, RADIUS, balls, fill, step } from "./drum";

// Tombala's cage in 3D (index.jsx; the SVG one, Cage.jsx, stands in while
// three.js loads and where there's no WebGL): a ball of wire on its axle
// between two posts, on a board, a crank on its right, the balls not drawn
// yet tumbling inside as it turns (drum.js, whose axle, its z, is the x
// here: its x, y, z are z, y, -x), each with its number. It turns by
// `angle` (degrees, clockwise, its crank here or on another page) and, for
// a number drawn (`spin`), TURNS times round in `ms`; then that ball rolls
// out of the cage's bottom into the cup in front and sits there, big, till
// the next. `out`: the numbers out of the cage. It draws only while
// something moves. Its axle's hub, where the crank turns, marked on the
// canvas (`data-axle`) for the hand that turns it.
const TURNS = 1.5;
const ROLL_MS = 700;
const WIRE = 0.016;
const R = CAGE + WIRE;
const POST = R + 0.3;
const FLOOR = -R - 0.42;
const HUB = new Vector3(POST + 0.2, 0, 0);
const ARM = 0.5;
const DOOR = new Vector3(0, -R - 0.05, 0.25);
const CUP = new Vector3(0, FLOOR + 0.3, 0.95);
const BIG = 2.4;
// the balls moved in steps of the same length, however long a frame
// takes (an uneven step sets them shaking), as many as a frame needs up
// to MOST; still when the fastest is slower than REST (units a second)
const STEP = 1 / 60;
const MOST = 3;
const REST = 0.1;
const UP = new Vector3(0, 1, 0);
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

// the balls' numbers, ten across, nine down: each twice round its ball's
// middle, a cell as wide as twice its height as a sphere's map needs
function numbers() {
  const c = document.createElement("canvas");
  c.width = 1280;
  c.height = 576;
  const x = c.getContext("2d");
  x.fillStyle = "#fdf6e3";
  x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = "#b71c1c";
  x.font = "bold 36px system-ui, sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  for (let i = 0; i < ALL; i++)
    for (const u of [32, 96])
      x.fillText(
        String(i + 1),
        (i % 10) * 128 + u,
        Math.floor(i / 10) * 64 + 33,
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
  scene.add(new HemisphereLight(0xfff8e1, 0x1b5e20, 1.7));
  const sun = new DirectionalLight(0xffffff, 2.4);
  sun.position.set(3, 6, 5);
  scene.add(sun);

  // the cage's wire red, its axle and crank steel
  const wire = new MeshStandardMaterial({
    color: 0xc62828,
    metalness: 0.3,
    roughness: 0.4,
  });
  const steel = new MeshStandardMaterial({
    color: 0xb0b6bb,
    metalness: 0.35,
    roughness: 0.35,
  });
  const brass = new MeshStandardMaterial({
    color: 0xd4b04c,
    metalness: 0.4,
    roughness: 0.3,
  });
  const redWood = new MeshStandardMaterial({
    color: 0xa3302a,
    roughness: 0.6,
  });
  const black = new MeshStandardMaterial({ color: 0x262626, roughness: 0.55 });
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
  const knob = (at, r, material) => {
    const m = new Mesh(new SphereGeometry(r, 16, 12), material);
    m.position.copy(at);
    return m;
  };

  // the cage: rings through the axle, a few across it, the door's two
  // close in its middle, brass caps where the rings meet; the axle and
  // the crank turn with it, its red handle hanging at rest
  const drum = new Group();
  for (let k = 0; k < 12; k++) {
    const ring = new Mesh(new TorusGeometry(R, WIRE, 6, 96), wire);
    ring.rotation.x = (k * Math.PI) / 12;
    drum.add(ring);
  }
  for (const f of [-0.55, -0.12, 0.12, 0.55]) {
    const x = f * R;
    const ring = new Mesh(
      new TorusGeometry(Math.sqrt(R * R - x * x), WIRE, 6, 96),
      wire,
    );
    ring.rotation.y = Math.PI / 2;
    ring.position.x = x;
    drum.add(ring);
  }
  for (const x of [-R, R]) drum.add(knob(new Vector3(x, 0, 0), 0.07, brass));
  drum.add(rod(new Vector3(-POST - 0.12, 0, 0), HUB, 0.035, steel));
  const bend = new Vector3(HUB.x, -ARM, 0);
  const grip = new Vector3(HUB.x + 0.12, -ARM, 0);
  drum.add(rod(HUB, bend, 0.028, steel));
  drum.add(rod(bend, grip, 0.028, steel));
  drum.add(rod(grip, new Vector3(grip.x + 0.55, -ARM, 0), 0.07, redWood, 0.05));
  scene.add(drum);

  // the stand: a red post each side, a brass bearing on each for the
  // axle, the black board, the cup on it in front
  for (const x of [-POST, POST]) {
    const post = new Mesh(new BoxGeometry(0.16, -FLOOR - 0.1, 0.16), redWood);
    post.position.set(x, (FLOOR - 0.1) / 2, 0);
    scene.add(post);
    scene.add(knob(new Vector3(x, 0, 0), 0.09, brass));
  }
  const board = new Mesh(new BoxGeometry(2 * POST + 0.9, 0.16, 1.9), black);
  board.position.set(0, FLOOR - 0.08, 0.1);
  scene.add(board);
  const cup = new Mesh(new CylinderGeometry(0.34, 0.24, 0.14, 24), brass);
  cup.position.set(CUP.x, FLOOR + 0.07, CUP.z);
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
  let raf = 0;
  let then = 0;
  let quiet = 0;
  let due = 0;
  let theta = 0;
  let extra = 0;
  let spin = null;
  let roll = null;
  let cupped = null;
  const roll3 = new Quaternion();
  const axis = new Vector3();

  const frame = (now) => {
    raf = 0;
    const dt = then ? Math.min((now - then) / 1000, MOST * STEP) : STEP;
    then = now;
    let target = (-props.angle * Math.PI) / 180 + extra;
    if (spin) {
      const t = Math.min((now - spin.at) / spin.ms, 1);
      target -= TURNS * 2 * Math.PI * ease(t);
      if (t === 1) {
        extra -= TURNS * 2 * Math.PI;
        spin = null;
      }
    }
    const from = theta;
    theta += (target - theta) * Math.min(1, dt * 18);
    due += dt;
    const steps = Math.floor(due / STEP + 1e-6);
    due -= steps * STEP;
    let fast = 0;
    for (let k = 0; k < steps; k++)
      fast = step(
        b,
        from + ((theta - from) * k) / steps,
        from + ((theta - from) * (k + 1)) / steps,
        STEP,
      );
    drum.rotation.x = theta;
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
      if (t < 0.5) m.position.lerpVectors(roll.from, DOOR, ease(t * 2));
      else m.position.lerpVectors(DOOR, CUP, (t - 0.5) * 2 * (t - 0.5) * 2);
      m.scale.setScalar(1 + (BIG - 1) * t);
      m.quaternion.slerpQuaternions(roll.turned, facing.quaternion, t);
      if (t === 1) roll = null;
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
        for (let i = 0; i < ALL; i++) {
          b.on[i] = out.has(i + 1) ? 0 : 1;
          if (b.on[i]) meshes[i].visible = true;
          else hide(i);
        }
        fill(b);
        for (let f = 0; f < 180; f++) step(b, theta, theta, 1 / 60);
        last.set(b.p);
        cupped = next.out.length ? newest : null;
        if (cupped !== null) toCup(cupped);
      } else
        for (let i = 0; i < ALL; i++) {
          if (!b.on[i] || !out.has(i + 1)) continue;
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
              from: meshes[i].position.clone(),
              turned: meshes[i].quaternion.clone(),
            };
          else toCup(i);
        }
      if (next.spin && !before?.spin && !first)
        spin = { at: performance.now(), ms: next.ms };
      wake();
    },
    stop() {
      cancelAnimationFrame(raf);
      seen.disconnect();
      scene.traverse((o) => o.geometry?.dispose());
      sphere.dispose();
      for (const m of [wire, steel, brass, redWood, black, ivory]) m.dispose();
      map.dispose();
      renderer.dispose();
    },
  };
}

export default function Cage3D({ out, angle, spin, ms }) {
  const ref = useRef(null);
  const world = useRef(null);
  useEffect(() => {
    world.current = build(ref.current);
    return () => world.current.stop();
  }, []);
  useEffect(() => {
    world.current.set({ out, angle, spin, ms });
  }, [out, angle, spin, ms]);
  return (
    <canvas
      ref={ref}
      className={`tm-cage${spin ? " spin" : ""}`}
      aria-hidden="true"
    />
  );
}
