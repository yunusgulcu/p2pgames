// How much a player's cloud saves take on the site (functions/api/sync.js,
// which refuses more; cloud.js never sends it), in letters. The most there
// is: a match of Okey 50 rounds long, its steps 220,000 packed and the rest
// 11,000; a save of a jigsaw of 1,000 pieces, 36,000.
export const DATA = 64 * 1024; // an item, but for its steps
export const STEPS = 512 * 1024; // a game's steps
// What ⋯ → Send feedback takes (functions/api/feedback.js, Feedback.jsx)
export const WORDS = 4000;
export const PICTURES = 3;
export const PICTURE = 600 * 1024; // each
export const ABOUT = 64 * 1024; // what goes with it by itself
