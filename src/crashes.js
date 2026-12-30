// How often a public table's game has crashed on this page, a reload
// between two of them too (sessionStorage): what crashed it is in the room,
// so trying again brings it back, for everyone who comes. Tried again TRIES
// times, the next try starts the table afresh (root.jsx); a crash or two
// never costs anyone a good game, and once the table has run a WELL without
// one they're forgotten.
export const TRIES = 2;
export const WELL = 60_000;

const KEY = "crashes";
const read = () => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
};
const write = (all) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // storage blocked: never afresh
  }
};

export const crashed = (table) => {
  const all = read();
  write({ ...all, [table]: (all[table] ?? 0) + 1 });
};
export const spent = (table) => (read()[table] ?? 0) > TRIES;
export const forget = (table) => write({ ...read(), [table]: undefined });
