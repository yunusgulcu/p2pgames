import bd from "./assets/bd.svg";
import bl from "./assets/bl.svg";
import kd from "./assets/kd.svg";
import kl from "./assets/kl.svg";
import nd from "./assets/nd.svg";
import nl from "./assets/nl.svg";
import pd from "./assets/pd.svg";
import pl from "./assets/pl.svg";
import qd from "./assets/qd.svg";
import ql from "./assets/ql.svg";
import rd from "./assets/rd.svg";
import rl from "./assets/rl.svg";

// Wikimedia Commons' chess pieces, by Cburnett (CC BY-SA 3.0, Credits.jsx),
// white's then black's
const DRAWN = {
  p: [pl, pd],
  n: [nl, nd],
  b: [bl, bd],
  r: [rl, rd],
  q: [ql, qd],
  k: [kl, kd],
};

export default function Piece({ seat, kind, className }) {
  return (
    <img
      className={className}
      src={DRAWN[kind][seat]}
      alt=""
      draggable="false"
    />
  );
}
