import { random } from "lodash-es";
import { dealNext, take } from "./rules";

// A bot (Table's): any card of those held out to it, as it can't tell them
// apart either
export default {
  play: (state, seat) =>
    state.phase === "over"
      ? dealNext(state)
      : take(state, seat, random(state.hands[state.from].length - 1)),
  wait: (state) => (state.phase === "over" ? 5000 : 1500),
};
