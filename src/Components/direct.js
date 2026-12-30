import { playerOf } from "../presence";
import { inPublic } from "../publicRooms";

// What's sent straight to the pages in the room now, and to no one who comes
// later: never the room's shared state, which a page that joins is given
// whole, in one message that has to stay under 256 KB. It goes down a data
// channel of its own (Chrome's and Safari's limit a message too, so in
// pieces) on each connection y-webrtc has made, and to this browser's other
// tabs, which have none. What's for one player alone goes only to their own
// pages, each page's `peer` in its presence beside whose it is, and through
// no one else's.
const CHANNEL = 100; // the same on both ends, so neither has to offer it
const PIECE = 16000;
const MOST = 400000; // letters: a longer one is dropped
const KNOWN = 5000; // messages, not to be heard twice
// In a public room (publicRooms.js) only a reaction or an emote is said, and
// where one points: short, and no more a second than a table of eight sends
// (Pointers.jsx, 60 ms apart). What's over is neither heard nor passed on,
// so one page can't have the others flood the rest
const SHORT = 4000;
const A_SECOND = 200;

// `text` in pieces, each led by whether more follow. ASCII alone, so none is
// cut inside a letter and a letter's a byte.
export function piecesOf(text) {
  const ascii = text.replace(
    /[\u0080-\uffff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
  const n = Math.max(1, Math.ceil(ascii.length / PIECE));
  return Array.from(
    { length: n },
    (_, i) => (i < n - 1 ? "+" : ".") + ascii.slice(i * PIECE, (i + 1) * PIECE),
  );
}

// whether one more is let through now (`now` in ms), `most` a second
export function letting(most) {
  let since = -Infinity;
  let n = 0;
  return (now) => {
    if (now - since >= 1000) [since, n] = [now, 0];
    n += 1;
    return n <= most;
  };
}

// takes pieces as they come, in order, and gives `take` each whole text, one
// longer than `most` dropped
export function joining(take, most = MOST) {
  let got = "";
  let over = false;
  return (piece) => {
    if (typeof piece !== "string") return;
    over ||= got.length + piece.length > most;
    got = over ? "" : got + piece.slice(1);
    if (piece[0] !== ".") return;
    if (!over) take(got);
    got = "";
    over = false;
  };
}

// `hear` gets what the others `send`, each once. A page that hears one passes
// it on to those its sender isn't connected to: two who can't reach each
// other hear each other through a third. Not in a public room, where what's
// heard is the player's whose connection it came over (`hear`'s second,
// presence.js), null for nobody's; undefined, this browser's own other tab.
export function direct(provider, hear) {
  const lines = new Map(); // y-webrtc's connection → its channel
  const heard = new Set();
  const know = (id) => {
    heard.add(id);
    if (heard.size > KNOWN) heard.delete(heard.values().next().value);
  };
  const tabs = new BroadcastChannel(`talk-${provider.roomName}`);
  const pagesOf = (user) =>
    [...provider.awareness.getStates().values()]
      .filter((s) => s?.user?.id === user)
      .map((s) => s.peer);
  // whether it went to anyone; `to`, a user's id: to them alone
  const pass = ({ id, reached, said, to = null }) => {
    const { room } = provider;
    if (!room) return false;
    const theirs = to === null ? null : pagesOf(to);
    const left = (peer) =>
      !reached.includes(peer) && (!theirs || theirs.includes(peer));
    const on = [...room.webrtcConns].filter(
      ([peer, conn]) => left(peer) && lines.get(conn)?.readyState === "open",
    );
    const beside = [...room.bcConns].filter(left);
    const all = [...reached, room.peerId, ...on.map(([p]) => p), ...beside];
    const text = JSON.stringify({ id, reached: all, said, only: theirs });
    for (const [, conn] of on) {
      for (const piece of piecesOf(text)) lines.get(conn).send(piece);
    }
    if (beside.length) tabs.postMessage(text);
    return on.length + beside.length > 0;
  };
  const take = (text, peer) => {
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      return;
    }
    const { id, reached, said, only } = message ?? {};
    if (typeof id !== "string" || id.length > 100) return;
    if (!Array.isArray(reached)) return;
    if (heard.has(id)) return;
    // another tab's, in this browser
    if (only && !only.includes?.(provider.room?.peerId)) return;
    know(id);
    if (peer !== undefined && inPublic())
      return hear(said, playerOf(provider.awareness, peer));
    hear(said);
    if (!only) pass({ id, reached, said });
  };
  const open = (conn, peer) => {
    const { _pc: pc } = conn.peer;
    if (!pc || lines.has(conn)) return;
    const line = pc.createDataChannel("talk", {
      negotiated: true,
      id: CHANNEL,
    });
    const open = !!inPublic();
    const lets = letting(open ? A_SECOND : Infinity);
    const hears = joining((text) => take(text, peer), open ? SHORT : MOST);
    line.onmessage = (e) => lets(performance.now()) && hears(e.data);
    line.onclose = () => lines.delete(conn);
    lines.set(conn, line);
  };
  const met = new WeakSet();
  const meet = () => {
    const { awareness, room } = provider;
    if (!room) return;
    if (awareness.getLocalState()?.peer !== room.peerId)
      awareness.setLocalStateField("peer", room.peerId);
    room.webrtcConns.forEach((conn, peer) => {
      if (met.has(conn)) return;
      met.add(conn);
      if (conn.peer.connected) open(conn, peer);
      else conn.peer.once("connect", () => open(conn, peer));
    });
  };
  tabs.onmessage = (e) => take(e.data);
  provider.on("peers", meet);
  meet();
  return {
    send(said, to) {
      const id = crypto.randomUUID();
      know(id);
      return pass({ id, reached: [], said, to });
    },
    close() {
      provider.off("peers", meet);
      tabs.close();
      lines.forEach((line) => line.close());
    },
  };
}
