// ms before each bot's move, as sessionStorage's botPace says (the tests'),
// or null: the game's own
export function botPace() {
  try {
    return sessionStorage.getItem("botPace");
  } catch {
    // blocked
    return null;
  }
}
