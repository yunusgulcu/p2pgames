import React, { useMemo, useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { useWebRtc, useAwareness } from "../vendor/y-react";
import { useAuthStore } from "../hooks/useStore";
import { signalingServers, peerOpts } from "../constants";
import { useRoomGame } from "./Menu";
import { PointerMarks, crowded, overPrivate, sender } from "./Pointers";

const colors = ["orange", "blue", "yellow", "green"];

// the games whose pointers aren't drawn here, where they are on screen:
// turned with the seats as each player's laid out (Pointers.jsx)
const disabledGames = ["okey", "batak", "backgammon"];

export default function Awareness() {
  const { roomId } = useParams();
  const [game] = useRoomGame();
  const disabled = disabledGames.includes(game);
  const [connectedUsers, setConnectedUsers] = useState([]);

  const provider = useWebRtc(roomId, {
    signaling: signalingServers,
    peerOpts,
  });
  const { states, localID, setLocalState } = useAwareness(provider.awareness);
  const currentUser = useAuthStore((state) => state.currentUser);

  // the same object while the player's the same, under any new copy of them
  const { id, name, color } = currentUser ?? {};
  const userData = useMemo(
    () => (id ? { id, name, color } : null),
    [id, name, color],
  );

  useEffect(() => {
    if (!userData) return;

    setLocalState((prevState) => {
      // the same player, or a new name for them (the menu)
      if (prevState?.user?.id === userData.id) {
        return prevState.user.name === userData.name
          ? prevState
          : { ...prevState, user: userData };
      }
      return {
        color: colors[Math.floor(Math.random() * colors.length)],
        ...prevState,
        user: userData,
      };
    });

    if (disabled) return;
    // your pointer, where it is on screen (Pointers.jsx)
    const send = sender((at) =>
      setLocalState((prevState) => ({
        ...prevState,
        x: at?.x ?? null,
        y: at?.y ?? null,
        user: userData,
      })),
    );
    const move = (e) => {
      const off = overPrivate(e.target) || crowded(provider.awareness);
      send(off ? null : { x: e.clientX, y: e.clientY });
    };
    window.addEventListener("pointermove", move);
    return () => {
      window.removeEventListener("pointermove", move);
      send.cancel();
    };
  }, [disabled, userData, setLocalState, provider.awareness]);

  useEffect(() => {
    const updateConnectedUsers = () => {
      setConnectedUsers(Array.from(states.entries()));
    };

    updateConnectedUsers();

    provider.awareness.on("change", updateConnectedUsers);

    return () => {
      provider.awareness.off("change", updateConnectedUsers);
    };
  }, [provider.awareness, states]);

  // you to the others (above), and their pointers: who's here is the
  // menu's (Menu.jsx)
  if (disabled || crowded(provider.awareness)) return null;
  return (
    <PointerMarks
      marks={connectedUsers
        .filter(
          ([id, state]) =>
            id !== localID &&
            state.x &&
            !overPrivate(document.elementFromPoint(state.x, state.y)),
        )
        .map(([id, state]) => ({
          id,
          x: state.x,
          y: state.y,
          name: state.user?.name,
          color: state.user?.color,
        }))}
    />
  );
}
