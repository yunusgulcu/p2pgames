import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useDoc } from "../vendor/y-react";
import { customNanoid } from "../utils/customNanoid";

// The site's address with no room: a new one, playing Okey till its players
// pick another game, known on this page at once, so its first page needn't
// wait to hear it (root.jsx)
export default function NewRoom() {
  const navigate = useNavigate();
  const doc = useDoc();
  useEffect(() => {
    const id = customNanoid(4);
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
