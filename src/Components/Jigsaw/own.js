import { useEffect } from "react";
import { create } from "zustand";
import { useAuthStore } from "../../hooks/useStore";
import { inPublic } from "../../publicRooms";
import { straight } from "../Talk";

// A player's own picture for the jigsaw. It's kept on their device alone:
// the room has only which one it is and whose (`picture` in the table's map,
// { id, by }), so no copy of the room, save, stat or backup has the picture.
// Every other page asks for it whenever it comes, over the pages' direct
// line (direct.js), and has it while it's open: with its player gone, a
// painting instead. Made small, to be there soon, and drawn anew, so where
// and when it was taken is gone too.
export const MOST = 120000; // letters
const SIZES = [
  [960, 0.75],
  [960, 0.55],
  [720, 0.5],
  [480, 0.4],
];

// one from another page, as `small` makes them, or not one
export const isPicture = (own) =>
  typeof own?.src === "string" &&
  own.src.length <= MOST &&
  /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(own.src);

// the part of a picture `w` by `h` that fills a frame of 4:3, its middle:
// [x, y, width, height]
export function middle(w, h) {
  const [wide, high] = [Math.min(w, (h * 4) / 3), Math.min(h, (w * 3) / 4)];
  return [(w - wide) / 2, (h - high) / 2, wide, high];
}

// throws for a file that's no picture this browser can open
export async function small(file) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  for (const [wide, quality] of SIZES) {
    canvas.width = wide;
    canvas.height = (wide * 3) / 4;
    const page = canvas.getContext("2d");
    // white under what's see-through
    page.fillStyle = "#fff";
    page.fillRect(0, 0, canvas.width, canvas.height);
    const part = middle(image.width, image.height);
    page.drawImage(image, ...part, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL("image/jpeg", quality);
    if (isPicture({ src })) return src;
  }
  throw new Error("too big");
}

const KEY = "jigsaw-picture";
const ASK_MS = 5000; // asked again, not there yet
const SOON_MS = 500; // nobody to ask yet

// the picture this page has, { id, src }, its own or sent to it
const usePicture = create(() => ({}));
// this device's own
function kept() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

export function share(map, src, by) {
  const id = crypto.randomUUID();
  usePicture.setState({ id, src });
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, src }));
  } catch {
    // storage full or blocked: there till this page is closed
  }
  map.set("picture", { id, by });
}
export function takeOut(map) {
  if (kept().id === map.get("picture")?.id) localStorage.removeItem(KEY);
  map.delete("picture");
}

// the room's, { src, by }, once this page has it; in a public room none, nor
// one asked for: a stranger's could be anything
export function useOwnPicture(map) {
  const own = inPublic() ? undefined : map.get("picture");
  const has = usePicture();
  const id = own?.id;
  const here = !!id && has.id === id;
  useEffect(() => {
    if (here) return;
    // no longer the room's: let go of
    usePicture.setState({ id: undefined, src: undefined });
    if (!id) return;
    if (kept().id === id) return usePicture.setState(kept());
    let timer;
    const ask = () => {
      const user = useAuthStore.getState().currentUser?.id;
      const sent = straight.send({ picture: { ask: id, user } });
      timer = setTimeout(ask, sent ? ASK_MS : SOON_MS);
    };
    ask();
    return () => clearTimeout(timer);
  }, [id, here]);
  useEffect(() => {
    straight.hear.picture = ({ ask, user, id, src }) => {
      const now = !inPublic() && map.get("picture")?.id;
      if (!now) return;
      if (ask === now) {
        const mine = kept().id === now ? kept() : null;
        // through another page where there's no line straight to them
        if (mine)
          straight.send({ picture: mine }, user) ||
            straight.send({ picture: mine });
      } else if (id === now && isPicture({ src }))
        usePicture.setState({ id, src });
    };
    return () => delete straight.hear.picture;
  }, [map]);
  return here && isPicture(has) ? { src: has.src, by: own.by } : null;
}
