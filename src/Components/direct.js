// What's sent straight to the pages in the room now, and to no one who comes
// later: never the room's shared state, which a page that joins is given
// whole, in one message that has to stay under 256 KB. It goes down a data
// channel of its own (Chrome's and Safari's limit a message too, so in
// pieces) on each connection y-webrtc has made, and to this browser's other
// tabs, which have none.
const CHANNEL = 100; // the same on both ends, so neither has to offer it
const PIECE = 16000;
const MOST = 400000; // letters: a longer one is dropped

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

// takes pieces as they come, in order, and gives `take` each whole text
export function joining(take) {
  let got = "";
  let over = false;
  return (piece) => {
    if (typeof piece !== "string") return;
    over ||= got.length + piece.length > MOST;
    got = over ? "" : got + piece.slice(1);
    if (piece[0] !== ".") return;
    if (!over) take(got);
    got = "";
    over = false;
  };
}

// `hear` gets what the others `send`, each once. A page that hears one passes
// it on to those its sender isn't connected to: two who can't reach each
// other hear each other through a third.
export function direct(provider, hear) {
  const lines = new Map(); // y-webrtc's connection → its channel
  const heard = new Set();
  const tabs = new BroadcastChannel(`talk-${provider.roomName}`);
  const pass = ({ id, reached, said }) => {
    const { room } = provider;
    if (!room) return;
    const on = [...room.webrtcConns].filter(
      ([peer, conn]) =>
        !reached.includes(peer) && lines.get(conn)?.readyState === "open",
    );
    const beside = [...room.bcConns].filter((peer) => !reached.includes(peer));
    const all = [...reached, room.peerId, ...on.map(([p]) => p), ...beside];
    const text = JSON.stringify({ id, reached: all, said });
    for (const [, conn] of on) {
      for (const piece of piecesOf(text)) lines.get(conn).send(piece);
    }
    if (beside.length) tabs.postMessage(text);
  };
  const take = (text) => {
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      return;
    }
    const { id, reached, said } = message ?? {};
    if (typeof id !== "string" || !Array.isArray(reached)) return;
    if (heard.has(id)) return;
    heard.add(id);
    hear(said);
    pass({ id, reached, said });
  };
  const open = (conn) => {
    const { _pc: pc } = conn.peer;
    if (!pc || lines.has(conn)) return;
    const line = pc.createDataChannel("talk", {
      negotiated: true,
      id: CHANNEL,
    });
    line.onmessage = (
      (piece) => (e) =>
        piece(e.data)
    )(joining(take));
    line.onclose = () => lines.delete(conn);
    lines.set(conn, line);
  };
  const met = new WeakSet();
  const meet = () =>
    provider.room?.webrtcConns.forEach((conn) => {
      if (met.has(conn)) return;
      met.add(conn);
      if (conn.peer.connected) open(conn);
      else conn.peer.once("connect", () => open(conn));
    });
  tabs.onmessage = (e) => take(e.data);
  provider.on("peers", meet);
  meet();
  return {
    send(said) {
      const id = crypto.randomUUID();
      heard.add(id);
      pass({ id, reached: [], said });
    },
    close() {
      provider.off("peers", meet);
      tabs.close();
      lines.forEach((line) => line.close());
    },
  };
}
