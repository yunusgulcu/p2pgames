import { Buffer } from "node:buffer";
import { createHash, createHmac } from "node:crypto";
import dgram from "node:dgram";

// A TURN relay on this machine, for the tests of what goes through one alone
// (the public rooms): the site's own is on the network, where no test goes.
// Only what a browser asks of one (RFC 8656), over UDP and IPv4: it lets in
// whoever knows to log in, and carries to anyone.
const COOKIE = Buffer.from([0x21, 0x12, 0xa4, 0x42]);
const [ALLOCATE, SEND, DATA] = [0x003, 0x016, 0x017];
// a request's answer, by its type
const [OK, NO] = [0x100, 0x110];
const HERE = "127.0.0.1";
const [USER, PASS, REALM] = ["test", "test", "here"];
const KEY = createHash("md5").update(`${USER}:${REALM}:${PASS}`).digest();

const u16 = (...all) => {
  const b = Buffer.alloc(all.length * 2);
  all.forEach((n, i) => b.writeUInt16BE(n, i * 2));
  return b;
};
const attr = (type, value) =>
  Buffer.concat([
    u16(type, value.length),
    value,
    Buffer.alloc(-value.length & 3),
  ]);
const mixed = (four) => four.map((byte, i) => byte ^ COOKIE[i]);
const address = (type, { address, port }) =>
  attr(
    type,
    Buffer.concat([
      u16(1, port ^ 0x2112),
      mixed(Buffer.from(address.split(".").map(Number))),
    ]),
  );
const message = (type, id, attrs, sign) => {
  const body = Buffer.concat(attrs);
  const head = (more) =>
    Buffer.concat([u16(type, body.length + more), COOKIE, id, body]);
  if (!sign) return head(0);
  const hmac = createHmac("sha1", KEY).update(head(24)).digest();
  return Buffer.concat([head(24), attr(0x0008, hmac)]);
};

function read(packet) {
  const attrs = {};
  for (let at = 20; at + 4 <= packet.length;) {
    const size = packet.readUInt16BE(at + 2);
    attrs[packet.readUInt16BE(at)] = packet.subarray(at + 4, at + 4 + size);
    at += 4 + size + (-size & 3);
  }
  const to = attrs[0x0012];
  return {
    type: packet.readUInt16BE(0),
    id: packet.subarray(8, 20),
    signed: !!attrs[0x0008],
    data: attrs[0x0013],
    channel: attrs[0x000c]?.readUInt16BE(0),
    peer: to && {
      port: to.readUInt16BE(2) ^ 0x2112,
      address: mixed(to.subarray(4, 8)).join("."),
    },
  };
}

const bound = (socket) =>
  new Promise((done) => socket.bind(0, HERE, () => done(socket)));

// started: its `iceServers`, as /api/turn gives them. Never in the way of the
// tests ending.
export async function startRelay() {
  const server = await bound(dgram.createSocket("udp4").unref());
  // each page's own address on it, by the page's: { out, peers }, `peers`
  // those it has a channel to, both ways (a channel's number, under 32768, is
  // never a port here)
  const pages = new Map();

  async function allocate(page) {
    const out = await bound(dgram.createSocket("udp4").unref());
    const mine = { out, peers: new Map() };
    out.on("message", (data, from) => {
      const channel = mine.peers.get(from.port);
      const packet = channel
        ? Buffer.concat([u16(channel, data.length), data])
        : message(DATA, Buffer.alloc(12), [
            address(0x0012, from),
            attr(0x0013, data),
          ]);
      server.send(packet, page.port, page.address);
    });
    return mine;
  }

  server.on("message", async (packet, page) => {
    const mine = pages.get(page.port);
    // what's sent by a channel, its number and length first
    if (packet[0] >> 6 === 1) {
      const to = mine?.peers.get(packet.readUInt16BE(0));
      const end = 4 + packet.readUInt16BE(2);
      if (to) mine.out.send(packet.subarray(4, end), to.port, to.address);
      return;
    }
    const { type, id, signed, data, channel, peer } = read(packet);
    if (type === SEND) return mine?.out.send(data, peer.port, peer.address);
    const answer = (kind, attrs) =>
      server.send(
        message(type | kind, id, attrs, signed),
        page.port,
        page.address,
      );
    if (type === ALLOCATE && !signed)
      return answer(NO, [
        attr(0x0009, Buffer.from([0, 0, 4, 1])),
        attr(0x0014, Buffer.from(REALM)),
        attr(0x0015, Buffer.from("once")),
      ]);
    if (type === ALLOCATE && !mine) pages.set(page.port, await allocate(page));
    if (channel) {
      mine.peers.set(channel, peer);
      mine.peers.set(peer.port, channel);
    }
    const { out } = pages.get(page.port) ?? {};
    answer(OK, [
      address(0x0020, page),
      ...(type === ALLOCATE ? [address(0x0016, out.address())] : []),
      attr(0x000d, Buffer.from([0, 0, 2, 88])),
    ]);
  });

  return [
    {
      urls: `turn:${HERE}:${server.address().port}?transport=udp`,
      username: USER,
      credential: PASS,
    },
  ];
}
