import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useDoc } from "../vendor/y-react";
import { PLAYS, pickMode } from "../Components/Menu";
import { customNanoid } from "../utils/customNanoid";

// never a word that's a game's own address
function newCode() {
  const id = customNanoid(4);
  return PLAYS.some((p) => p.links.includes(id)) ? newCode() : id;
}

// The site's address with no room: a new one, playing Okey till its players
// pick another game, or `play` (Menu.jsx's PLAYS) from the start, known on this page at once, so its first page needn't
// wait to hear it (root.jsx)
export default function NewRoom({ play }) {
  const navigate = useNavigate();
  const doc = useDoc();
  useEffect(() => {
    const id = newCode();
    doc.getMap("room").set("game", play?.game ?? "okey");
    if (play) pickMode(play);
    try {
      sessionStorage.setItem("alone", id);
    } catch {
      // blocked: it listens for others first, as any page does
    }
    navigate(`/${id}`, { replace: true });
  }, [doc, navigate, play]);
  return null;
}
