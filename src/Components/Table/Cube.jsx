import { useEffect, useRef, useState } from "react";
import { PIPS } from "./dice";
import { toss } from "./toss";
import "./cube.css";

// A die is a cube: its faces where they are on a real one (opposite sides
// add up to 7), and the turn, about x and y, that shows each to the front
const FACES = {
  1: "",
  2: "rotateY(90deg)",
  3: "rotateX(90deg)",
  4: "rotateX(-90deg)",
  5: "rotateY(-90deg)",
  6: "rotateY(180deg)",
};
const SHOWN = {
  1: [0, 0],
  2: [0, -90],
  3: [-90, 0],
  4: [90, 0],
  5: [0, 90],
  6: [0, 180],
};

// A die on `n`, turned `yaw`, its shadow under it on the felt: thrown in
// (`toss`, toss.js), or lying still, up already when the page opened. Sized
// by --p, 0.8 of it across.
export default function Cube({ n, toss, yaw, lean, className = "", style }) {
  return (
    <span
      className={`tb-cube ${className}${toss ? "" : " still"}${lean ? " leans" : ""}`}
      data-n={n}
      style={{
        ...toss?.style,
        ...style,
        "--rx": `${SHOWN[n][0]}deg`,
        "--ry": `${SHOWN[n][1]}deg`,
        "--rz": `${yaw}deg`,
        "--lean": lean && `${lean}deg`,
      }}
    >
      <span className="shadow" />
      <span className="hop">
        <span className="cube">
          {Object.entries(FACES).map(([face, turn]) => (
            <span
              key={face}
              className="face"
              style={{ transform: `${turn} translateZ(var(--cube-half))` }}
            >
              {PIPS[face].map((at) => (
                <i key={at} style={{ gridArea: at }} />
              ))}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}

// A die by itself, thrown as it's first drawn if it's `fresh` (a new throw,
// a new key), within `most` ms, `onLand` as it first hits the felt; `square`:
// put down straight.
export function Thrown({ n, fresh, most, onLand, square }) {
  const [yaw] = useState(() => Math.random() * 60 - 30);
  const [thrown, setThrown] = useState(() =>
    fresh ? toss(yaw, 1, most) : null,
  );
  const land = useRef(onLand);
  land.current = onLand;
  useEffect(() => {
    if (!thrown) return;
    const heard = setTimeout(() => land.current?.(), thrown.lands);
    // still from then: one moved in the page would be thrown again
    const over = setTimeout(() => setThrown(null), thrown.over);
    return () => {
      clearTimeout(heard);
      clearTimeout(over);
    };
  }, [thrown]);
  return <Cube n={n} toss={thrown} yaw={square ? 0 : yaw} />;
}
