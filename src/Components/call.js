import { toast } from "react-hot-toast";
import { create } from "zustand";
import { peerOpts, webrtc } from "../constants";
import { muted, useAuthStore, useMuted } from "../hooks/useStore";
import { t } from "../i18n";
import { inPublic } from "../publicRooms";

// A voice call in the room, for whoever joins it (Talk.jsx's plate): the
// others neither hear it nor are heard. Each two in it have a connection of
// their own beside the game's, so nothing that goes wrong with it touches
// the game; it's set up over the pages' direct line (direct.js), and a
// page says it's in it in its presence (`call`). Nothing's kept or recorded.
// A page leaves by itself when it's reloaded or goes to another room. A
// public room (publicRooms.js) has none: strangers don't hear each other,
// whatever another page says of one.
//
// `on`: this page is in it; `mic`: heard, or silent in it; `who`: the others
// in it, [{ id, name }]
export const useCall = create(() => ({ on: false, mic: true, who: [] }));

export const canCall = () =>
  webrtc && !!globalThis.navigator?.mediaDevices?.getUserMedia && !inPublic();

const LOOK_MS = 2000; // how often one that didn't connect is tried again
const WAIT_MS = 10000; // an offer not answered by then is made again

let room = null; // { provider, send } of the room this page is in
let own = null; // the microphone's sound, while in the call
let timer;
const lines = new Map(); // another page's id (its presence's `peer`) → line

const pages = () => [...(room?.provider.awareness.getStates().values() ?? [])];
const myId = () => useAuthStore.getState().currentUser?.id;
// the others' pages in the call, not another of your own
const callers = () =>
  inPublic()
    ? []
    : pages().filter(
        (s) => s?.call === true && s.peer && s.user?.id && s.user.id !== myId(),
      );

function drop(peer) {
  const line = lines.get(peer);
  if (!line) return;
  lines.delete(peer);
  line.pc.close();
  line.audio.remove();
}

function open(peer, user) {
  drop(peer);
  const pc = new RTCPeerConnection(peerOpts.config);
  // in the page: some browsers stop one that isn't
  const audio = document.createElement("audio");
  audio.dataset.call = user;
  audio.autoplay = true;
  audio.muted = muted(user);
  document.body.append(audio);
  const line = { pc, audio, user, at: Date.now(), seen: false };
  lines.set(peer, line);
  own.getTracks().forEach((track) => pc.addTrack(track, own));
  pc.ontrack = ({ streams, track }) => {
    audio.srcObject = streams[0] ?? new MediaStream([track]);
    audio.play().catch(() => {});
  };
  pc.onicecandidate = ({ candidate }) => {
    if (candidate) tell(peer, user, { ice: candidate });
  };
  return line;
}

const tell = (to, user, what) =>
  room.send({ call: { from: room.provider.room?.peerId, to, ...what } }, user);

async function offer(peer, user) {
  const { pc } = open(peer, user);
  try {
    await pc.setLocalDescription();
    if (!tell(peer, user, { sdp: pc.localDescription })) drop(peer);
  } catch {
    if (lines.get(peer)?.pc === pc) drop(peer);
  }
}

// What another page sent to set its line up
export async function heardCall({ from, to, sdp, ice }) {
  const me = room?.provider.room?.peerId;
  if (!own || !canCall()) return;
  if (!me || to !== me || typeof from !== "string") return;
  // only one who says they're in the call is let hear it: none listens unseen
  const user = callers().find((s) => s.peer === from)?.user.id;
  if (!user) return;
  const pc = sdp?.type === "offer" ? open(from, user).pc : lines.get(from)?.pc;
  try {
    if (sdp) {
      await pc?.setRemoteDescription(sdp);
      if (sdp.type !== "offer") return;
      await pc.setLocalDescription();
      tell(from, user, { sdp: pc.localDescription });
    } else if (ice) await pc?.addIceCandidate(ice);
  } catch {
    // one that didn't connect is made again (look)
  }
}

// The lines as they should be: one to each page in the call, made by the
// page whose id comes first, so two never offer at once
function look() {
  const here = callers();
  const who = [
    ...new Map(
      here.map(({ user }) => [
        user.id,
        { id: user.id, name: String(user.name ?? "").slice(0, 40) },
      ]),
    ).values(),
  ];
  const was = useCall.getState();
  if (JSON.stringify(who) !== JSON.stringify(was.who)) {
    useCall.setState({ who });
    const [first] = who.filter(({ id }) => !muted(id));
    if (first && !was.on && !was.who.length && canCall())
      toast(t(`${first.name} is on a voice call: join it from 💬`));
  }
  if (!own) return;
  const me = room.provider.room?.peerId;
  for (const [peer, line] of lines) {
    const on = here.some((s) => s.peer === peer);
    line.seen ||= on;
    const lost =
      line.pc.connectionState === "failed" ||
      (!line.pc.remoteDescription && Date.now() - line.at > WAIT_MS);
    if (lost || (line.seen && !on)) drop(peer);
  }
  for (const { peer, user } of here)
    if (me && me < peer && !lines.has(peer)) offer(peer, user.id);
}

useMuted.subscribe(() =>
  lines.forEach(({ audio, user }) => (audio.muted = muted(user))),
);

// throws if the microphone isn't let
export async function joinCall() {
  if (own || !canCall()) return;
  const at = room;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  // the room left, or joined twice, while the browser asked
  if (own || !at || at !== room)
    return stream.getTracks().forEach((track) => track.stop());
  own = stream;
  // the microphone unplugged, or taken back in the browser
  own.getTracks().forEach((track) => (track.onended = leaveCall));
  useCall.setState({ on: true, mic: true });
  room.provider.awareness.setLocalStateField("call", true);
  timer = setInterval(look, LOOK_MS);
  look();
}

export function leaveCall() {
  if (!own) return;
  clearInterval(timer);
  own.getTracks().forEach((track) => track.stop());
  own = null;
  [...lines.keys()].forEach(drop);
  useCall.setState({ on: false });
  room?.provider.awareness.setLocalStateField("call", false);
}

export function setMic(mic) {
  own?.getTracks().forEach((track) => (track.enabled = mic));
  useCall.setState({ mic });
}

// The room this page is in now, `send` its direct line's: the last one's
// call is left. Gives what stops it.
export function callIn(provider, send) {
  room = { provider, send };
  useCall.setState({ who: [] });
  const { awareness } = provider;
  awareness.on("change", look);
  look();
  return () => {
    leaveCall();
    awareness.off("change", look);
    room = null;
  };
}
