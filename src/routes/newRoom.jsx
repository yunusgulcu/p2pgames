import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useDoc } from "../vendor/y-react";
import { publicRoom } from "../publicRooms";
import { customNanoid } from "../utils/customNanoid";

// never a public room's
function newCode() {
  const id = customNanoid(4);
  return publicRoom(id) ? newCode() : id;
}

// The site's address with no room: a new one, playing Okey till its players
// pick another game, known on this page at once, so its first page needn't
// wait to hear it (root.jsx)
export default function NewRoom() {
  const navigate = useNavigate();
  const doc = useDoc();
  useEffect(() => {
    const id = newCode();
    doc.getMap("room").set("game", "okey");
    try {
      sessionStorage.setItem("alone", id);
    } catch {
      // blocked: it listens for others first, as any page does
    }
    navigate(`/${id}`, { replace: true });
  }, [doc, navigate]);
  return null;
}
