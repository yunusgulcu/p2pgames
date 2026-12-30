// How much a player's cloud saves take on the site (functions/api/sync.js,
// which refuses more; cloud.js never sends it), in letters. The most there
// is: a match of Okey 50 rounds long, its steps 220,000 packed and the rest
// 11,000; a save of a jigsaw of 1,000 pieces, 36,000.
export const DATA = 64 * 1024; // an item, but for its steps
export const STEPS = 512 * 1024; // a game's steps
