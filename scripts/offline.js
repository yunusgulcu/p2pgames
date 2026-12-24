import { Socket } from "node:net";

// No unit test goes to the network (vite.config.js): whatever would, fetch
// too, fails here. The e2e's pages have their own (playwright.config.js)
Socket.prototype.connect = () => {
  throw new Error("A test tried to go to the network");
};
