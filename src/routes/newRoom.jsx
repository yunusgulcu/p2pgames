import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useDoc } from "../vendor/y-react";
import { pickMode } from "../Components/Menu";
import { closedRoom, publicRoom } from "../publicRooms";
import { customNanoid } from "../utils/customNanoid";

// never a public room's, nor a name that's no room
function newCode() {
  const id = customNanoid(4);
  return publicRoom(id) || closedRoom(id) ? newCode() : id;
}

// The site's address with no room: a new one, playing Okey till its players
// pick another game, known on this page at once, so its first page needn't
// wait to hear it (root.jsx). `game` and `mode`: the one it starts at, where
// the address named a game with no public room (publicRooms.js)
export default function NewRoom({ game = "okey", mode }) {
  const navigate = useNavigate();
  const doc = useDoc();
  useEffect(() => {
    const id = newCode();
    doc.getMap("room").set("game", game);
    if (mode) pickMode({ game, mode });
    try {
      sessionStorage.setItem("alone", id);
    } catch {
      // blocked: it listens for others first, as any page does
    }
    navigate(`/${id}`, { replace: true });
  }, [doc, navigate, game, mode]);
  return null;
}
