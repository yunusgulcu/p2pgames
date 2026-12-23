const hold = (e) => e.cancelable && e.preventDefault();

// While a finger drags something, from its press till the release
// (`letGo`), the browser takes none of it for a scroll: let go on the move,
// Chromium on Linux has one still running on, and swallows the tap after it
export function holdTouch() {
  addEventListener("touchmove", hold, { passive: false });
}
export function letGo() {
  removeEventListener("touchmove", hold);
}
