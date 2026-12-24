import { toast } from "react-hot-toast";
import { t } from "./i18n";

// The rooms anyone can walk into: a game's name is the code of one, always
// at that game (/yacht, or /yat, which goes there), its next tables
// /yacht-2, /yacht-3…; every other code is a private room's. Strangers meet
// there, so in one:
// - pages reach each other only through the TURN relay (main.jsx), so no one
//   learns another's address;
// - what's said is a reaction or an emote (Talk.jsx), or on a voice call to
//   whoever joins it, each of them a tap to mute (call.js); nothing's drawn
//   (Drawing.jsx), and no page keeps the room (lastRoom.js);
// - a turn has its time, whoever's gone is played by a bot (hooks/useGone.js),
//   a player whose turns run out in a row too (hooks/useTurnTimer.js),
//   and nothing that ends or replaces a game, or frees another's seat, is in ⋯.
// Every page keeps to it by itself: there's no server to hold one to it.
// The ones most played, for strangers to find each other in few rooms; never
// one where they'd write or draw for each other (Draw and guess, Hangman).
export const PUBLIC = {
  okey: ["okey"],
  yacht: ["yacht", "yat"],
  batak: ["batak"],
  backgammon: ["backgammon", "tavla"],
  chess: ["chess", "satranc"],
  pisti: ["pisti"],
  dominoes: ["dominoes", "domino"],
};

// the public room a code is, { game, n: which table, id: its one code }, or
// null
export function publicRoom(code) {
  const [, name, n = "1"] =
    code.toLowerCase().match(/^([a-z]+)(?:-([1-9]\d?))?$/) ?? [];
  const game = Object.keys(PUBLIC).find((g) => PUBLIC[g].includes(name));
  if (!game) return null;
  return { game, n: Number(n), id: tableCode(game, Number(n)) };
}
export const tableCode = (game, n) => (n > 1 ? `${game}-${n}` : game);

// the one this page is in, or null; a page never changes rooms
export const inPublic = () =>
  publicRoom(globalThis.location?.pathname.split("/")[1] ?? "");

// a turn's seconds there, where no more or less was picked
export const PUBLIC_SECONDS = 60;

// a seat given up there by whoever isn't playing it (`leave()`), and why
export const giveUp = (leave) => {
  leave();
  toast(t("Your time ran out twice: a bot plays for you till you sit down"), {
    id: "idle",
    duration: Infinity,
  });
};
