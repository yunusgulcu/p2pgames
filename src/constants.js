// where pages find each other. The e2e tests' dev server (vite --mode e2e,
// playwright.config.js) has y-webrtc's own on this machine: no test goes to
// the network
const live = "wss://webrtc-signaling.fly.dev";
// WebRTC turned off (Firefox's media.peerconnection.enabled) or missing: no
// one to reach, so none, as each page announced there would throw making
// its peer; tabs on the same device still share the room (BroadcastChannel)
// (found as simple-peer finds it, its old prefixed names too)
export const webrtc = !!(
  globalThis.RTCPeerConnection ||
  globalThis.webkitRTCPeerConnection ||
  globalThis.mozRTCPeerConnection
);
export const signalingServers = !webrtc
  ? []
  : import.meta.env.MODE === "e2e"
    ? ["ws://localhost:4444"]
    : [live];

// simple-peer's options, through y-webrtc: its own STUN servers until
// main.jsx gets a TURN relay login (functions/api/turn.js)
export const peerOpts = { config: {} };
