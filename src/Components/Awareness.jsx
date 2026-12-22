import { useEffect, useMemo } from "react";
import { useParams } from "react-router-dom";
import { useWebRtc, useAwareness } from "../vendor/y-react";
import { useAuthStore } from "../hooks/useStore";
import { signalingServers, peerOpts } from "../constants";

// you to the others in the room: who you are, in this page's presence (who's
// here is the menu's to show, Menu.jsx)
export default function Awareness() {
  const { roomId } = useParams();
  const provider = useWebRtc(roomId, {
    signaling: signalingServers,
    peerOpts,
  });
  const { setLocalState } = useAwareness(provider.awareness);
  const currentUser = useAuthStore((state) => state.currentUser);

  // the same object while the player's the same, under any new copy of them
  const { id, name, color } = currentUser ?? {};
  const user = useMemo(
    () => (id ? { id, name, color } : null),
    [id, name, color],
  );
  useEffect(() => {
    if (user) setLocalState((prevState) => ({ ...prevState, user }));
  }, [user, setLocalState]);
  return null;
}
