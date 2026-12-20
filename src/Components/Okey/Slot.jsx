import { useCallback, useEffect, useRef } from "react";
import { useDrop } from "react-dnd";
import { useCursor, usePlace } from "../../hooks/useCursor";
import "./slot.css";
import Tile from "./Tile";

function Slot({
  type = "HAND",
  tile,
  onDrop,
  onOver,
  index,
  showBorder,
  className,
  canDiscard,
  disabled,
  onDragOff,
  onFlip,
  // what lies under its tile (a pile's next tile, DiscardPile)
  under,
  // a place for the keys' cursor (useCursor) on your rack: { id, group,
  // lift }, Space putting a tile down here as a drop does
  place,
  ...props
}) {
  const [{ isOver, held }, drop] = useDrop(
    () => ({
      // a pending draw's ghost goes only around the rack (Tile.jsx)
      accept: type === "HAND" ? ["TILE", "GHOST"] : "TILE",
      drop: (e) => {
        onDrop(e.tile, index); // react-dnd only takes an object or nothing back
      },
      // canDrop: (e) =>
      //   (type === "DRAW" ? e.tile.source.includes("hand") : false) &&
      //   (type === "DISCARD" ? canDiscard : true),
      collect: (monitor) => ({
        isOver: !!monitor.isOver(),
        held: monitor.isOver() ? monitor.getItem()?.tile : null,
      }),
    }),
    [index, canDiscard, onDrop, type],
  );
  const box = useRef(null);
  const ref = useCallback(
    (el) => {
      box.current = el;
      drop(el);
    },
    [drop],
  );
  // an empty slot's a stop only for a tile being carried to it
  const cursor = usePlace(place?.id ?? null, {
    ...place,
    el: () => box.current,
    tile,
    filled: !!tile,
    stop: (carrying) => (carrying ? (place?.fits?.(carrying) ?? true) : !!tile),
    drop: (item) => onDrop(item.tile, index, true),
  });
  const lifted = useCursor((s) => cursor && s.lifted?.tile);
  // your rack shows what the tile held over one of its slots would do
  const over = held ?? (lifted || null);
  useEffect(() => onOver?.(index, over), [onOver, index, over]);
  return (
    <div
      ref={ref}
      className={[
        "slot",
        showBorder && "border",
        // where a tile dragged over your rack will land
        type === "HAND" && isOver && "over",
        cursor && "cursor",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {under}
      {/* a tile of its own per tile: one that moves to another slot doesn't
          carry over the slide shown before it was dropped (rack.css) */}
      {tile && (
        <Tile
          key={tile.id}
          tile={tile}
          disabled={disabled}
          onDragOff={onDragOff}
          onFlip={onFlip}
          still={type === "DISCARD"}
        />
      )}
    </div>
  );
}

export default Slot;
