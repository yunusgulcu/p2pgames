// An error sent to Sentry by itself: whether it got there, so whoever sees it
// knows to tell us where it didn't (an ad blocker stops Sentry's scripts, or
// what they send; a build served on this computer has none, main.jsx).
const WAIT_MS = 10000;

// what was sent, by where it was thrown: Sentry drops the same one sent twice
// in a row, and says nothing
const sent = new Map();

export function sendError(error) {
  const key = String(error?.stack ?? error);
  if (!sent.has(key)) sent.set(key, send(error));
  return sent.get(key);
}

function send(error) {
  if (!window.Sentry) return Promise.resolve(false);
  return new Promise((done) => {
    setTimeout(done, WAIT_MS, false);
    // its loader's, then its SDK's own once that's here
    window.Sentry.onLoad(() => {
      const { Sentry } = window;
      let id;
      Sentry.getClient()?.on("afterSendEvent", (event, answer) => {
        if (event.event_id === id) done(answer?.statusCode < 300);
      });
      id = Sentry.captureException(error);
    });
    window.Sentry.forceLoad();
  });
}
